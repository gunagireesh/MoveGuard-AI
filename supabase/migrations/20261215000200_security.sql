-- MoveGuard AI: Row Level Security, column grants and the functions that change roles,
-- connections and approvals. Nothing is readable until a policy here allows it.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------- helpers (not reachable from the API)

create or replace function private.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid())
$$;

create or replace function private.display_name(uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(full_name, ''), 'MoveGuard user') from public.profiles where id = uid
$$;

-- True when the signed-in user has a live, patient-approved connection that includes this permission.
-- A physiotherapist connection stops working at once if the verified role is removed.
create or replace function private.has_access(patient uuid, scope text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.caregiver_connections c
    where c.patient_id = patient and c.member_id = (select auth.uid()) and c.status = 'active'
      and (c.member_role = 'caregiver' or private.my_role() = 'physiotherapist')
      and case scope
        when 'any' then true
        when 'activity' then c.share_activity
        when 'observations' then c.share_observations
        when 'discomfort' then c.share_discomfort
        when 'plans' then c.share_plans
        else false end)
$$;

create or replace function private.is_physio_for(patient uuid, scope text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_role() = 'physiotherapist' and private.has_access(patient, scope) and exists (
    select 1 from public.caregiver_connections c
    where c.patient_id = patient and c.member_id = (select auth.uid()) and c.status = 'active' and c.member_role = 'physiotherapist')
$$;

create or replace function private.can_view_plan(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.exercise_plans e where e.id = p
      and (e.patient_id = (select auth.uid()) or private.has_access(e.patient_id, 'plans'))
      and (e.status <> 'draft' or e.created_by = (select auth.uid())))
$$;

create or replace function private.can_edit_plan(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.exercise_plans e where e.id = p and e.created_by = (select auth.uid())
      and (e.patient_id = (select auth.uid()) or private.is_physio_for(e.patient_id, 'plans')))
$$;

create or replace function private.log(subject uuid, act text, info jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (subject_id, actor_id, actor_name, action, detail)
  values (subject, (select auth.uid()), coalesce(private.display_name((select auth.uid())), 'MoveGuard'), act, info)
$$;

create or replace function private.invite_hash(code text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex')
$$;

revoke execute on all functions in schema private from public;
-- Only what the policies below need.
grant execute on function private.my_role(), private.has_access(uuid, text), private.is_physio_for(uuid, text),
  private.can_view_plan(uuid), private.can_edit_plan(uuid) to authenticated;

create table private.invite_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index invite_attempts_user on private.invite_attempts (user_id, at);

-- ---------------------------------------------------------------- triggers

create or replace function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_touch before update on public.profiles for each row execute function private.touch_updated_at();
create trigger user_settings_touch before update on public.user_settings for each row execute function private.touch_updated_at();

-- Every new account gets a profile. The sign-up form's values are checked, never trusted:
-- a role in the metadata is ignored, and a bad age is dropped so sign-up cannot fail here.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  a int;
begin
  if (m ->> 'age') ~ '^\d{1,3}$' then a := (m ->> 'age')::int; end if;
  if a not between 13 and 120 then a := null; end if;
  insert into public.profiles (id, full_name, age, language)
  values (new.id, left(coalesce(m ->> 'full_name', ''), 80), a,
          case when m ->> 'language' in ('en','ta','hi','te') then m ->> 'language' else 'en' end)
  on conflict (id) do nothing;
  return new;
end $$;
create trigger moveguard_new_user after insert on auth.users for each row execute function private.handle_new_user();

-- Any change to an approved plan removes the approval: the label must match what was reviewed.
create or replace function private.plan_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if (new.title, new.notes) is distinct from (old.title, old.notes) then
    new.approved_by := null;
    new.approver_name := null;
    new.approved_at := null;
    new.approval_note := null;
  end if;
  return new;
end $$;
create trigger exercise_plans_changed before update on public.exercise_plans for each row execute function private.plan_changed();

create or replace function private.plan_items_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.exercise_plans
     set approved_by = null, approver_name = null, approved_at = null, approval_note = null
   where id = coalesce(new.plan_id, old.plan_id) and approved_at is not null;
  return null;
end $$;
create trigger plan_exercises_changed after insert or update or delete on public.plan_exercises
  for each row execute function private.plan_items_changed();

-- In-app alert for each connected person the patient chose to notify.
create or replace function private.alert_caregivers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.caregiver_alerts (patient_id, member_id, connection_id, discomfort_report_id)
  select c.patient_id, c.member_id, c.id, new.id
    from public.caregiver_connections c
    join public.profiles p on p.id = c.member_id
   where c.patient_id = new.user_id and c.status = 'active' and c.notify_discomfort and c.share_discomfort
     and (c.member_role = 'caregiver' or p.role = 'physiotherapist');
  return null;
end $$;
create trigger discomfort_reports_alert after insert on public.discomfort_reports
  for each row execute function private.alert_caregivers();

-- Acoustic numbers are accepted only while the voice_trends consent is on.
create or replace function private.check_voice_consent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.acoustic is not null and not coalesce((
      select granted from public.user_consents
       where user_id = new.user_id and consent_type = 'voice_trends' order by id desc limit 1), false) then
    raise exception 'voice_trends consent is not active' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger voice_checkins_consent before insert or update on public.voice_checkins
  for each row execute function private.check_voice_consent();

create or replace function private.feedback_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.physiotherapist_name := coalesce(private.display_name(new.physiotherapist_id), '');
  return new;
end $$;
create trigger feedback_name before insert on public.physiotherapist_feedback for each row execute function private.feedback_name();

create or replace function private.feedback_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notification_history (user_id, channel, kind, status, detail)
  values (new.patient_id, 'in_app', 'physio_feedback', 'posted', new.physiotherapist_name);
  return null;
end $$;
create trigger feedback_notify after insert on public.physiotherapist_feedback for each row execute function private.feedback_notify();

-- ---------------------------------------------------------------- RLS on, all default grants off

do $$
declare t text;
begin
  foreach t in array array['profiles','user_settings','user_consents','exercise_library','favourite_exercises','workout_sessions',
    'exercise_session_records','exercise_sets','exercise_metrics','movement_observations','discomfort_reports','voice_checkins',
    'caregiver_connections','caregiver_alerts','exercise_plans','plan_exercises','physiotherapist_feedback','notification_history',
    'professional_verifications','audit_log']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- policies: own data

create policy own_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy own_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- No "role" here: users cannot change their own role.
grant update (full_name, age, height_cm, weight_kg, language, units, experience, goal, exercise_types, onboarded_at) on public.profiles to authenticated;

create policy own_all on public.user_settings for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant insert, update, delete on public.user_settings to authenticated;

create policy own_select on public.user_consents for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.user_consents for insert to authenticated with check (user_id = (select auth.uid()));
grant insert (user_id, consent_type, granted, policy_version) on public.user_consents to authenticated;

create policy read_all on public.exercise_library for select to authenticated using (true);

create policy own_all on public.favourite_exercises for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant insert, delete on public.favourite_exercises to authenticated;

create policy own_all on public.workout_sessions for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy team_select on public.workout_sessions for select to authenticated using (private.has_access(user_id, 'activity'));
create policy own_all on public.exercise_sets for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy team_select on public.exercise_sets for select to authenticated using (private.has_access(user_id, 'activity'));
create policy own_all on public.exercise_session_records for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy team_select on public.exercise_session_records for select to authenticated using (private.has_access(user_id, 'observations'));
create policy own_all on public.exercise_metrics for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy team_select on public.exercise_metrics for select to authenticated using (private.has_access(user_id, 'observations'));
create policy own_all on public.movement_observations for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy team_select on public.movement_observations for select to authenticated using (private.has_access(user_id, 'observations'));
grant insert, delete on public.workout_sessions, public.exercise_sets, public.exercise_session_records,
  public.exercise_metrics, public.movement_observations to authenticated;

create policy own_all on public.discomfort_reports for all to authenticated using (user_id = (select auth.uid())) with check (
  user_id = (select auth.uid())
  and (session_id is null or exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid()))));
create policy team_select on public.discomfort_reports for select to authenticated using (private.has_access(user_id, 'discomfort'));
grant insert, delete on public.discomfort_reports to authenticated;

-- Check-ins are never shared with a care team.
create policy own_all on public.voice_checkins for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant insert, delete on public.voice_checkins to authenticated;
grant update (acoustic) on public.voice_checkins to authenticated;

create policy own_select on public.notification_history for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.notification_history for insert to authenticated with check (user_id = (select auth.uid()) and channel = 'sms');
create policy own_update on public.notification_history for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant insert (user_id, channel, kind, recipient, status, detail) on public.notification_history to authenticated;
grant update (read_at) on public.notification_history to authenticated;

create policy subject_select on public.audit_log for select to authenticated using (subject_id = (select auth.uid()));

-- ---------------------------------------------------------------- policies: care team

-- Rows are changed only through the functions below. The invitation hash is not readable by anyone.
create policy party_select on public.caregiver_connections for select to authenticated using (patient_id = (select auth.uid()) or member_id = (select auth.uid()));
revoke select on public.caregiver_connections from authenticated;
grant select (id, patient_id, member_id, member_role, status, invite_expires_at, share_activity, share_observations, share_discomfort,
  share_plans, notify_discomfort, created_at, approved_at, ended_at) on public.caregiver_connections to authenticated;

create policy patient_select on public.caregiver_alerts for select to authenticated using (patient_id = (select auth.uid()));
create policy member_select on public.caregiver_alerts for select to authenticated using (member_id = (select auth.uid()) and private.has_access(patient_id, 'discomfort'));
create policy member_update on public.caregiver_alerts for update to authenticated using (member_id = (select auth.uid())) with check (member_id = (select auth.uid()));
grant update (read_at) on public.caregiver_alerts to authenticated;

create policy plan_select on public.exercise_plans for select to authenticated using (
  (patient_id = (select auth.uid()) or private.has_access(patient_id, 'plans'))
  and (status <> 'draft' or created_by = (select auth.uid())));
create policy plan_insert on public.exercise_plans for insert to authenticated with check (
  created_by = (select auth.uid()) and (
    (patient_id = (select auth.uid()) and source in ('self','suggestion'))
    or (source = 'clinician' and private.is_physio_for(patient_id, 'plans'))));
create policy plan_update on public.exercise_plans for update to authenticated using (private.can_edit_plan(id)) with check (private.can_edit_plan(id));
create policy plan_delete on public.exercise_plans for delete to authenticated using (private.can_edit_plan(id));
grant insert (id, patient_id, created_by, source, title, notes) on public.exercise_plans to authenticated;
grant update (title, notes, status) on public.exercise_plans to authenticated;
grant delete on public.exercise_plans to authenticated;

create policy item_select on public.plan_exercises for select to authenticated using (private.can_view_plan(plan_id));
create policy item_insert on public.plan_exercises for insert to authenticated with check (private.can_edit_plan(plan_id));
create policy item_update on public.plan_exercises for update to authenticated using (private.can_edit_plan(plan_id)) with check (private.can_edit_plan(plan_id));
create policy item_delete on public.plan_exercises for delete to authenticated using (private.can_edit_plan(plan_id));
grant insert, update, delete on public.plan_exercises to authenticated;

create policy feedback_select on public.physiotherapist_feedback for select to authenticated using (
  patient_id = (select auth.uid()) or (physiotherapist_id = (select auth.uid()) and private.is_physio_for(patient_id, 'any')));
create policy feedback_insert on public.physiotherapist_feedback for insert to authenticated with check (
  physiotherapist_id = (select auth.uid()) and private.is_physio_for(patient_id, 'any')
  and (session_id is null or exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = patient_id)));
grant insert (patient_id, physiotherapist_id, session_id, message) on public.physiotherapist_feedback to authenticated;

create policy verification_select on public.professional_verifications for select to authenticated using (
  user_id = (select auth.uid()) or private.my_role() = 'admin');

-- ---------------------------------------------------------------- functions called by the app

-- Saves one workout and its detail rows in a single transaction. Safe to repeat: the same id is stored once.
create or replace function public.save_workout(payload jsonb) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  sid uuid := (payload ->> 'id')::uuid;
  n int;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  insert into public.workout_sessions (id, user_id, exercise, category, tracking, started_at, ended_at, duration_ms, reps, sets,
      target_reps, hold_ms, distance_m, distance_source, source)
  values (sid, auth.uid(), payload ->> 'exercise', coalesce(payload ->> 'category', 'full_body'), payload ->> 'tracking',
      (payload ->> 'started_at')::timestamptz, (payload ->> 'ended_at')::timestamptz, (payload ->> 'duration_ms')::int,
      coalesce((payload ->> 'reps')::int, 0), coalesce((payload ->> 'sets')::int, 1), (payload ->> 'target_reps')::int,
      (payload ->> 'hold_ms')::int, (payload ->> 'distance_m')::numeric, payload ->> 'distance_source', coalesce(payload ->> 'source', 'app'))
  on conflict (id) do nothing;
  get diagnostics n = row_count;
  if n = 0 then
    -- Already stored by this user: a repeated send. Anything else is an id that is not theirs.
    if exists (select 1 from public.workout_sessions where id = sid and user_id = auth.uid()) then return 'exists'; end if;
    raise exception 'workout id is not available' using errcode = '23505';
  end if;
  insert into public.exercise_session_records (session_id, user_id, exercise, camera_view, tracked_share, consistency_score, details)
  values (sid, auth.uid(), payload ->> 'exercise', payload ->> 'camera_view', (payload ->> 'tracked_share')::numeric,
      (payload ->> 'consistency_score')::smallint, coalesce(payload -> 'details', '{}'::jsonb));
  insert into public.exercise_sets (session_id, user_id, set_index, side, reps, duration_ms)
  select sid, auth.uid(), x.set_index, x.side, coalesce(x.reps, 0), x.duration_ms
    from jsonb_to_recordset(coalesce(payload -> 'set_rows', '[]'::jsonb)) as x(set_index int, side text, reps int, duration_ms int);
  insert into public.exercise_metrics (session_id, user_id, rep_index, metric, value, unit)
  select sid, auth.uid(), x.rep_index, x.metric, x.value, coalesce(x.unit, '')
    from jsonb_to_recordset(coalesce(payload -> 'metric_rows', '[]'::jsonb)) as x(rep_index int, metric text, value numeric, unit text);
  insert into public.movement_observations (session_id, user_id, code, description, reps_seen, reps_total)
  select sid, auth.uid(), x.code, left(coalesce(x.description, ''), 300), coalesce(x.reps_seen, 0), coalesce(x.reps_total, 0)
    from jsonb_to_recordset(coalesce(payload -> 'observation_rows', '[]'::jsonb)) as x(code text, description text, reps_seen int, reps_total int);
  return 'saved';
end $$;

-- A user can switch between patient and caregiver views. Neither gives access to anyone else's data.
create or replace function public.set_account_role(new_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare old_role text;
begin
  select role into old_role from public.profiles where id = auth.uid();
  if old_role is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if new_role not in ('patient','caregiver') then raise exception 'this role needs approval' using errcode = '42501'; end if;
  if old_role not in ('patient','caregiver') then raise exception 'this account role is managed by an administrator' using errcode = '42501'; end if;
  update public.profiles set role = new_role where id = auth.uid();
  perform private.log(auth.uid(), 'role_changed', jsonb_build_object('from', old_role, 'to', new_role));
  return new_role;
end $$;

create or replace function public.request_professional_verification(p_legal_name text, p_registration_body text, p_registration_number text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  insert into public.professional_verifications (user_id, legal_name, registration_body, registration_number)
  values (auth.uid(), trim(p_legal_name), trim(p_registration_body), trim(p_registration_number)) returning id into rid;
  perform private.log(auth.uid(), 'verification_requested');
  return rid;
end $$;

create or replace function public.review_professional_verification(p_request uuid, p_approve boolean, p_note text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  r public.professional_verifications;
  outcome text := case when p_approve then 'approved' else 'rejected' end;
begin
  if private.my_role() is distinct from 'admin' then raise exception 'administrators only' using errcode = '42501'; end if;
  select * into r from public.professional_verifications where id = p_request and status = 'pending' for update;
  if not found then raise exception 'no pending request' using errcode = 'P0002'; end if;
  if r.user_id = auth.uid() then raise exception 'you cannot review your own request' using errcode = '42501'; end if;
  update public.professional_verifications
     set status = outcome, review_note = p_note, reviewed_by = auth.uid(), reviewed_at = now()
   where id = r.id;
  if p_approve then update public.profiles set role = 'physiotherapist' where id = r.user_id and role <> 'admin'; end if;
  perform private.log(r.user_id, 'verification_' || outcome);
  insert into public.notification_history (user_id, channel, kind, status) values (r.user_id, 'in_app', 'verification_' || outcome, 'posted');
  return outcome;
end $$;

-- Removes a verified role. All of that person's physiotherapist connections stop working at once.
create or replace function public.revoke_professional_role(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() is distinct from 'admin' then raise exception 'administrators only' using errcode = '42501'; end if;
  update public.profiles set role = 'patient' where id = p_user and role = 'physiotherapist';
  if not found then raise exception 'not a verified physiotherapist' using errcode = 'P0002'; end if;
  perform private.log(p_user, 'verification_revoked');
end $$;

-- Patient creates an invitation. The code is returned once and only its hash is stored.
create or replace function public.create_invitation(p_role text, p_activity boolean default true, p_observations boolean default false,
  p_discomfort boolean default false, p_plans boolean default false, p_notify boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  code text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  cid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if (select count(*) from public.caregiver_connections where patient_id = auth.uid() and status = 'invited' and invite_expires_at > now()) >= 5 then
    raise exception 'too many open invitations' using errcode = '54000';
  end if;
  insert into public.caregiver_connections (patient_id, member_role, invite_hash, invite_expires_at,
      share_activity, share_observations, share_discomfort, share_plans, notify_discomfort)
  values (auth.uid(), p_role, private.invite_hash(code), now() + interval '7 days', p_activity, p_observations, p_discomfort, p_plans, p_notify and p_discomfort)
  returning id into cid;
  perform private.log(auth.uid(), 'invitation_created', jsonb_build_object('role', p_role));
  return jsonb_build_object('id', cid, 'code', code, 'expires_at', now() + interval '7 days');
end $$;

-- The invited person enters the code. This gives no access yet: the patient must approve.
-- Problems are returned, not raised, so failed guesses stay counted.
create or replace function public.accept_invitation(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  c public.caregiver_connections;
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if (select count(*) from private.invite_attempts where user_id = me and at > now() - interval '1 hour') >= 10 then return 'too_many_attempts'; end if;
  insert into private.invite_attempts (user_id) values (me);
  select * into c from public.caregiver_connections
   where invite_hash = private.invite_hash(p_code) and status = 'invited' and invite_expires_at > now() for update;
  if not found then return 'invalid_code'; end if;
  if c.patient_id = me then return 'own_invitation'; end if;
  if c.member_role = 'physiotherapist' and private.my_role() is distinct from 'physiotherapist' then return 'verification_required'; end if;
  if exists (select 1 from public.caregiver_connections
              where patient_id = c.patient_id and member_id = me and status in ('pending_approval','active')) then return 'already_connected'; end if;
  update public.caregiver_connections set member_id = me, status = 'pending_approval', invite_hash = null where id = c.id;
  perform private.log(c.patient_id, 'connection_requested', jsonb_build_object('role', c.member_role));
  insert into public.notification_history (user_id, channel, kind, status, detail)
  values (c.patient_id, 'in_app', 'connection_request', 'posted', private.display_name(me));
  return 'pending_approval';
end $$;

create or replace function public.respond_to_connection(p_connection uuid, p_approve boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare c public.caregiver_connections;
begin
  select * into c from public.caregiver_connections where id = p_connection and patient_id = auth.uid() and status = 'pending_approval' for update;
  if not found then raise exception 'no pending request' using errcode = 'P0002'; end if;
  update public.caregiver_connections
     set status = case when p_approve then 'active' else 'declined' end,
         approved_at = case when p_approve then now() end,
         ended_at = case when p_approve then null else now() end
   where id = c.id;
  perform private.log(c.patient_id, case when p_approve then 'access_granted' else 'access_declined' end,
    jsonb_build_object('role', c.member_role, 'member', private.display_name(c.member_id)));
  if p_approve then
    insert into public.notification_history (user_id, channel, kind, status, detail)
    values (c.member_id, 'in_app', 'connection_approved', 'posted', private.display_name(c.patient_id));
  end if;
  return case when p_approve then 'active' else 'declined' end;
end $$;

create or replace function public.update_connection_permissions(p_connection uuid, p_activity boolean, p_observations boolean,
  p_discomfort boolean, p_plans boolean, p_notify boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.caregiver_connections;
begin
  update public.caregiver_connections
     set share_activity = p_activity, share_observations = p_observations, share_discomfort = p_discomfort, share_plans = p_plans,
         notify_discomfort = p_notify and p_discomfort
   where id = p_connection and patient_id = auth.uid() and status in ('invited','pending_approval','active') returning * into c;
  if not found then raise exception 'connection not found' using errcode = 'P0002'; end if;
  perform private.log(auth.uid(), 'permissions_changed', jsonb_build_object('member', private.display_name(c.member_id), 'activity', p_activity,
    'observations', p_observations, 'discomfort', p_discomfort, 'plans', p_plans, 'notify', c.notify_discomfort));
end $$;

-- Either side can end a connection. Access stops immediately.
create or replace function public.end_connection(p_connection uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.caregiver_connections;
begin
  update public.caregiver_connections set status = 'revoked', ended_at = now(), invite_hash = null
   where id = p_connection and (patient_id = auth.uid() or member_id = auth.uid()) and status in ('invited','pending_approval','active')
   returning * into c;
  if not found then raise exception 'connection not found' using errcode = 'P0002'; end if;
  perform private.log(c.patient_id, 'access_revoked', jsonb_build_object('role', c.member_role, 'member', private.display_name(c.member_id)));
end $$;

-- The user's connections with the other person's name (profiles themselves are not shared).
create or replace function public.my_connections() returns table (
  id uuid, patient_id uuid, member_id uuid, member_role text, status text, other_name text, i_am_patient boolean,
  share_activity boolean, share_observations boolean, share_discomfort boolean, share_plans boolean, notify_discomfort boolean,
  invite_expires_at timestamptz, created_at timestamptz, approved_at timestamptz, ended_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.patient_id, c.member_id, c.member_role, c.status,
         private.display_name(case when c.patient_id = auth.uid() then c.member_id else c.patient_id end), c.patient_id = auth.uid(),
         c.share_activity, c.share_observations, c.share_discomfort, c.share_plans, c.notify_discomfort,
         c.invite_expires_at, c.created_at, c.approved_at, c.ended_at
    from public.caregiver_connections c
   where c.patient_id = auth.uid()
      -- A member sees live connections only, and a physiotherapist connection only while verified.
      or (c.member_id = auth.uid() and c.status in ('pending_approval','active')
          and (c.member_role = 'caregiver' or private.my_role() = 'physiotherapist'))
   order by c.created_at desc
$$;

-- Called when a care-team member opens a patient, so the patient can see who looked and when.
create or replace function public.open_patient_record(p_patient uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_access(p_patient, 'any') then raise exception 'no access' using errcode = '42501'; end if;
  if not exists (select 1 from public.audit_log where subject_id = p_patient and actor_id = auth.uid()
                  and action = 'record_opened' and created_at > now() - interval '15 minutes') then
    perform private.log(p_patient, 'record_opened');
  end if;
  return private.display_name(p_patient);
end $$;

-- The only way a plan gets the "Clinician reviewed" label.
create or replace function public.approve_plan(p_plan uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.exercise_plans;
begin
  select * into e from public.exercise_plans where id = p_plan for update;
  if not found or not private.is_physio_for(e.patient_id, 'plans') or (e.status = 'draft' and e.created_by is distinct from auth.uid()) then
    raise exception 'only a verified physiotherapist connected to this patient can approve the plan' using errcode = '42501';
  end if;
  if not exists (select 1 from public.plan_exercises where plan_id = p_plan) then
    raise exception 'the plan has no exercises' using errcode = '22023';
  end if;
  update public.exercise_plans
     set approved_by = auth.uid(), approver_name = private.display_name(auth.uid()), approved_at = now(), approval_note = p_note,
         status = case when status = 'draft' then 'active' else status end
   where id = p_plan;
  perform private.log(e.patient_id, 'plan_approved', jsonb_build_object('plan', e.title));
  insert into public.notification_history (user_id, channel, kind, status, detail)
  values (e.patient_id, 'in_app', 'plan_approved', 'posted', e.title);
end $$;

-- Signed-in users only. The anonymous role gets nothing.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('save_workout','set_account_role','request_professional_verification',
             'review_professional_verification','revoke_professional_role','create_invitation','accept_invitation','respond_to_connection',
             'update_connection_permissions','end_connection','my_connections','open_patient_record','approve_plan')
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
