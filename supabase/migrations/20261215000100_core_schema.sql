-- MoveGuard AI: core tables.
-- Additive only: creates new objects, changes or deletes nothing that already exists.
-- Run the files in this folder in name order. Access rules are in 20261215000200_security.sql:
-- never expose these tables without running that file too.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 80),
  age smallint check (age between 13 and 120),
  height_cm numeric(5,1) check (height_cm between 80 and 250),
  weight_kg numeric(5,1) check (weight_kg between 20 and 400),
  language text not null default 'en' check (language in ('en','ta','hi','te')),
  units text not null default 'metric' check (units in ('metric','imperial')),
  experience text check (experience in ('beginner','intermediate','advanced')),
  goal text check (goal in ('general_fitness','strength','mobility','weight_management','endurance','guided_recovery')),
  exercise_types text[] not null default '{}' check (cardinality(exercise_types) <= 12),
  -- Changed only by the functions in the security file, never directly by the user.
  role text not null default 'patient' check (role in ('patient','caregiver','physiotherapist','admin')),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- App settings and the emergency contact. Readable by the owner only, never by a care team.
create table public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  settings jsonb not null default '{}'::jsonb check (pg_column_size(settings) < 16384),
  emergency_contact jsonb check (pg_column_size(emergency_contact) < 4096),
  updated_at timestamptz not null default now()
);

-- Append-only: the newest row per type is the current choice.
create table public.user_consents (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  consent_type text not null check (consent_type in
    ('ai_workout_data','emergency_contact','emergency_location','auto_alert_no_response','contact_on_discomfort','voice_trends')),
  granted boolean not null,
  policy_version text not null default '2026-12',
  created_at timestamptz not null default now()
);
create index user_consents_latest on public.user_consents (user_id, consent_type, id desc);

create table public.exercise_library (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  name text not null,
  category text not null check (category in ('upper_body','lower_body','core','full_body','flexibility','yoga','cardio','rehab_guidance')),
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  target_area text not null,
  equipment text not null default 'None',
  instructions text[] not null default '{}',
  common_mistakes text[] not null default '{}',
  safety text[] not null default '{}',
  tracking text not null default 'manual' check (tracking in ('camera','manual')),
  media_url text,
  media_licence text,
  -- Stays 'not_reviewed' until a qualified person has really reviewed the entry.
  review_status text not null default 'not_reviewed' check (review_status in ('not_reviewed','reviewed')),
  reviewed_by text,
  reviewed_on date,
  created_at timestamptz not null default now(),
  check (review_status = 'not_reviewed' or (reviewed_by is not null and reviewed_on is not null))
);

create table public.favourite_exercises (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id text not null references public.exercise_library (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

-- One workout. Holds activity totals only; movement detail is in exercise_session_records,
-- so "share activity" and "share movement observations" can be separate permissions.
-- The id is created on the device, which makes retries and imports idempotent.
create table public.workout_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise text not null check (char_length(exercise) between 2 and 60),
  category text not null default 'full_body',
  tracking text not null check (tracking in ('camera','manual')),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_ms integer not null check (duration_ms between 0 and 86400000),
  reps integer not null default 0 check (reps between 0 and 10000),
  sets integer not null default 1 check (sets between 0 and 100),
  target_reps integer check (target_reps between 0 and 10000),
  hold_ms integer check (hold_ms between 0 and 86400000),
  distance_m numeric(9,1) check (distance_m between 0 and 500000),
  -- Distance is never estimated by the app: it is typed by the user or read from a device.
  distance_source text check (distance_source in ('user','device')),
  source text not null default 'app' check (source in ('app','device_import')),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (ended_at >= started_at),
  check ((distance_m is null) = (distance_source is null))
);
create index workout_sessions_user_time on public.workout_sessions (user_id, started_at desc);
create index workout_sessions_user_exercise on public.workout_sessions (user_id, exercise, started_at desc);

create table public.exercise_session_records (
  id bigint generated always as identity primary key,
  session_id uuid not null,
  user_id uuid not null default auth.uid(),
  exercise text not null,
  camera_view text check (camera_view in ('front','side')),
  tracked_share numeric(4,3) check (tracked_share between 0 and 1),
  -- Movement consistency indicator (0-100), or null for "insufficient data". Not a medical score.
  consistency_score smallint check (consistency_score between 0 and 100),
  -- Structured measurements and notes for showing the session again. Never video, images or audio.
  details jsonb not null default '{}'::jsonb check (pg_column_size(details) < 1048576),
  created_at timestamptz not null default now(),
  unique (session_id, exercise),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete cascade
);
create index exercise_session_records_user on public.exercise_session_records (user_id, created_at desc);

create table public.exercise_sets (
  id bigint generated always as identity primary key,
  session_id uuid not null,
  user_id uuid not null default auth.uid(),
  set_index smallint not null check (set_index between 1 and 100),
  side text check (side in ('left','right')),
  reps integer not null default 0 check (reps between 0 and 10000),
  duration_ms integer check (duration_ms between 0 and 86400000),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete cascade
);
create index exercise_sets_session on public.exercise_sets (session_id);

create table public.exercise_metrics (
  id bigint generated always as identity primary key,
  session_id uuid not null,
  user_id uuid not null default auth.uid(),
  -- Null = value for the whole session.
  rep_index integer check (rep_index between 1 and 10000),
  metric text not null check (char_length(metric) between 2 and 60),
  value numeric not null,
  unit text not null default '' check (char_length(unit) <= 16),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete cascade
);
create index exercise_metrics_session on public.exercise_metrics (session_id);

create table public.movement_observations (
  id bigint generated always as identity primary key,
  session_id uuid not null,
  user_id uuid not null default auth.uid(),
  code text not null check (char_length(code) between 2 and 60),
  description text not null default '' check (char_length(description) <= 300),
  reps_seen integer not null default 0 check (reps_seen >= 0),
  reps_total integer not null default 0 check (reps_total >= 0),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete cascade
);
create index movement_observations_session on public.movement_observations (session_id);
create index movement_observations_user_code on public.movement_observations (user_id, code);

create table public.discomfort_reports (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id uuid references public.workout_sessions (id) on delete set null,
  kind text not null check (kind in ('knee','hip','back','shoulder','leg','fatigue','dizziness','breathing','general')),
  body_area text check (char_length(body_area) <= 40),
  severity text not null check (severity in ('mild','moderate','severe')),
  started text not null check (started in ('now','today','this_week','longer')),
  notes text not null default '' check (char_length(notes) <= 500),
  reported_via text not null default 'button' check (reported_via in ('button','gesture','voice')),
  reported_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index discomfort_reports_user on public.discomfort_reports (user_id, reported_at desc);

create table public.voice_checkins (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Self-reported by the user.
  fatigue smallint not null check (fatigue between 0 and 10),
  exertion smallint not null check (exertion between 0 and 10),
  discomfort_note text not null default '' check (char_length(discomfort_note) <= 500),
  comment text not null default '' check (char_length(comment) <= 1000),
  input_method text not null check (input_method in ('voice','manual')),
  -- Experimental numbers measured on the device (for example average loudness). Only with consent.
  acoustic jsonb check (pg_column_size(acoustic) < 2048),
  checked_in_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index voice_checkins_user on public.voice_checkins (user_id, checked_in_at desc);
comment on table public.voice_checkins is 'Wellbeing check-ins. Audio recordings are never stored.';

create table public.caregiver_connections (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users (id) on delete cascade,
  member_id uuid references auth.users (id) on delete cascade,
  member_role text not null check (member_role in ('caregiver','physiotherapist')),
  status text not null default 'invited' check (status in ('invited','pending_approval','active','declined','revoked')),
  invite_hash text unique,
  invite_expires_at timestamptz,
  share_activity boolean not null default true,
  share_observations boolean not null default false,
  share_discomfort boolean not null default false,
  share_plans boolean not null default false,
  notify_discomfort boolean not null default false,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  ended_at timestamptz,
  check (member_id is null or member_id <> patient_id)
);
create index caregiver_connections_patient on public.caregiver_connections (patient_id, status);
create index caregiver_connections_member on public.caregiver_connections (member_id, status);
create unique index caregiver_connections_one_live on public.caregiver_connections (patient_id, member_id)
  where status in ('pending_approval','active');

create table public.caregiver_alerts (
  id bigint generated always as identity primary key,
  patient_id uuid not null references auth.users (id) on delete cascade,
  member_id uuid not null references auth.users (id) on delete cascade,
  connection_id uuid not null references public.caregiver_connections (id) on delete cascade,
  discomfort_report_id uuid references public.discomfort_reports (id) on delete cascade,
  channel text not null default 'in_app' check (channel in ('in_app')),
  -- 'posted' = shown in the caregiver's Alerts page. It does not mean a phone was notified.
  status text not null default 'posted' check (status in ('posted','failed')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index caregiver_alerts_member on public.caregiver_alerts (member_id, created_at desc);
create index caregiver_alerts_patient on public.caregiver_alerts (patient_id, created_at desc);

create table public.exercise_plans (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users (id) on delete cascade,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  source text not null default 'self' check (source in ('self','suggestion','clinician')),
  title text not null check (char_length(title) between 1 and 120),
  notes text not null default '' check (char_length(notes) <= 2000),
  status text not null default 'draft' check (status in ('draft','active','archived')),
  -- Filled only by approve_plan(), by a verified physiotherapist. Cleared when the plan changes.
  approved_by uuid references auth.users (id) on delete set null,
  approver_name text,
  approved_at timestamptz,
  approval_note text check (char_length(approval_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index exercise_plans_patient on public.exercise_plans (patient_id, status);

create table public.plan_exercises (
  id bigint generated always as identity primary key,
  plan_id uuid not null references public.exercise_plans (id) on delete cascade,
  exercise_id text not null references public.exercise_library (id),
  position smallint not null default 1 check (position between 1 and 50),
  sets smallint check (sets between 1 and 20),
  reps smallint check (reps between 1 and 200),
  hold_seconds smallint check (hold_seconds between 1 and 3600),
  days_per_week smallint check (days_per_week between 1 and 7),
  notes text not null default '' check (char_length(notes) <= 300)
);
create index plan_exercises_plan on public.plan_exercises (plan_id, position);

create table public.physiotherapist_feedback (
  id bigint generated always as identity primary key,
  patient_id uuid not null references auth.users (id) on delete cascade,
  physiotherapist_id uuid default auth.uid() references auth.users (id) on delete set null,
  physiotherapist_name text not null default '',
  session_id uuid references public.workout_sessions (id) on delete set null,
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index physiotherapist_feedback_patient on public.physiotherapist_feedback (patient_id, created_at desc);

create table public.notification_history (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  channel text not null check (channel in ('in_app','sms')),
  kind text not null check (char_length(kind) <= 40),
  -- Masked recipient for SMS. Never a full phone number.
  recipient text not null default '' check (char_length(recipient) <= 60),
  -- accepted_by_provider is not proof of delivery. mock_not_sent = test mode, nothing was sent.
  status text not null check (status in ('posted','accepted_by_provider','mock_not_sent','failed','not_configured')),
  detail text not null default '' check (char_length(detail) <= 300),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notification_history_user on public.notification_history (user_id, created_at desc);

create table public.professional_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  legal_name text not null check (char_length(legal_name) between 2 and 120),
  registration_body text not null check (char_length(registration_body) between 2 and 120),
  registration_number text not null check (char_length(registration_number) between 2 and 60),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  review_note text check (char_length(review_note) <= 500),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index professional_verifications_one_pending on public.professional_verifications (user_id) where status = 'pending';

-- Important account, permission and access events. subject_id = whose data or account it concerns.
create table public.audit_log (
  id bigint generated always as identity primary key,
  subject_id uuid not null references auth.users (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  actor_name text not null default '',
  action text not null check (char_length(action) <= 60),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_subject on public.audit_log (subject_id, created_at desc);
