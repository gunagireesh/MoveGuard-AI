/** Access-rule tests: the real migrations on a real PostgreSQL engine (PGlite), one role per request like Supabase. */
import { readFileSync } from 'node:fs'
import type { PGlite, Transaction } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { as, createDb } from './supabaseTestServer.mjs'
import { seedSql } from '../scripts/write-library-seed.mjs'

let db: PGlite
const U = {
  asha: '00000000-0000-4000-8000-000000000001',
  bala: '00000000-0000-4000-8000-000000000002',
  carer: '00000000-0000-4000-8000-000000000003',
  physio: '00000000-0000-4000-8000-000000000004',
  admin: '00000000-0000-4000-8000-000000000005',
}
type Who = keyof typeof U
const q = (who: Who | null, sql: string, v: unknown[] = []) => as(db, who ? U[who] : null, (tx: Transaction) => tx.query(sql, v)) as Promise<{ rows: Record<string, unknown>[]; affectedRows?: number }>
const count = async (who: Who | null, table: string, w = 'true') => Number((await q(who, `select count(*) as n from public.${table} where ${w}`)).rows[0].n)
const rpc = async (who: Who, call: string, v: unknown[] = []) => (await q(who, `select public.${call} as r`, v)).rows[0].r

const workout = (id: string, extra: object = {}) =>
  JSON.stringify({
    id, exercise: 'squat', category: 'lower_body', tracking: 'camera', started_at: '2026-12-15T08:00:00Z', ended_at: '2026-12-15T08:02:00Z', duration_ms: 120000, reps: 10,
    camera_view: 'side', tracked_share: 0.9, consistency_score: 80, details: { note: 'private note' },
    set_rows: [{ set_index: 1, reps: 10 }], metric_rows: [{ rep_index: 1, metric: 'knee_angle', value: 91.5, unit: 'deg' }],
    observation_rows: [{ code: 'trunk-lean', description: 'x', reps_seen: 3, reps_total: 10 }], ...extra,
  })
const W1 = '10000000-0000-4000-8000-000000000001'
const DETAIL = ['exercise_session_records', 'exercise_metrics', 'movement_observations']

/** Patient invites, member enters the code, patient approves. Returns the connection id. */
async function connect(patient: Who, member: Who, role: string, p: { act?: boolean; obs?: boolean; dis?: boolean; plans?: boolean; notify?: boolean } = {}) {
  const inv = (await rpc(patient, 'create_invitation($1,$2,$3,$4,$5,$6)', [role, p.act ?? true, p.obs ?? false, p.dis ?? false, p.plans ?? false, p.notify ?? false])) as { id: string; code: string }
  expect(await rpc(member, 'accept_invitation($1)', [inv.code])).toBe('pending_approval')
  await rpc(patient, 'respond_to_connection($1,true)', [inv.id])
  return inv.id
}

beforeAll(async () => {
  db = await createDb()
})
afterAll(() => db.close())
beforeEach(async () => {
  await db.exec('delete from auth.users')
  for (const [name, id] of Object.entries(U)) await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1,$2,$3)', [id, `${name}@example.test`, { full_name: name, age: '30', role: 'admin' }])
  await db.query(`update public.profiles set role='admin' where id=$1`, [U.admin])
  await db.query(`update public.profiles set role='physiotherapist' where id=$1`, [U.physio])
})

describe('setup', () => {
  it('seed file matches the app catalogue', () => {
    const file = readFileSync(new URL('../../supabase/migrations/20261215000300_exercise_library_seed.sql', import.meta.url), 'utf8')
    expect(file.replace(/\r\n/g, '\n')).toBe(seedSql())
  })
  it('every public table has RLS and gives nothing to anonymous visitors', async () => {
    const t = await db.query<{ relname: string; relrowsecurity: boolean }>(`select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and relkind='r'`)
    expect(t.rows.length).toBe(20)
    expect(t.rows.filter((r) => !r.relrowsecurity)).toEqual([])
    for (const { relname } of t.rows) await expect(q(null, `select * from public.${relname}`)).rejects.toThrow(/permission denied/)
    await expect(q(null, `select public.create_invitation('caregiver')`)).rejects.toThrow(/permission denied/)
  })
  it('sign-up makes a profile, ignores a role in the form data and survives a bad age', async () => {
    const id = '00000000-0000-4000-8000-0000000000aa'
    await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1,$2,$3)', [id, 'n@example.test', { full_name: 'N', age: '9', role: 'physiotherapist' }])
    const p = (await db.query<{ role: string; age: number | null }>('select * from public.profiles where id=$1', [id])).rows[0]
    expect(p).toMatchObject({ role: 'patient', age: null, full_name: 'N' })
  })
})

describe('users are isolated from each other', () => {
  beforeEach(async () => {
    await rpc('asha', 'save_workout($1)', [workout(W1)])
    await q('asha', `insert into public.discomfort_reports (id,user_id,kind,severity,started) values (gen_random_uuid(),$1,'knee','mild','now')`, [U.asha])
    await q('asha', `insert into public.voice_checkins (id,user_id,fatigue,exertion,input_method) values (gen_random_uuid(),$1,3,4,'manual')`, [U.asha])
    await q('asha', `insert into public.user_consents (user_id,consent_type,granted) values ($1,'ai_workout_data',true)`, [U.asha])
    await q('asha', `insert into public.user_settings (user_id,emergency_contact) values ($1,'{"name":"x"}')`, [U.asha])
  })
  it('owner sees the rows, nobody else does, admin included', async () => {
    for (const t of ['workout_sessions', 'exercise_sets', ...DETAIL, 'discomfort_reports', 'voice_checkins', 'user_consents', 'user_settings']) {
      expect(await count('asha', t), t).toBe(1)
      for (const other of ['bala', 'carer', 'physio', 'admin'] as const) expect(await count(other, t), `${t} as ${other}`).toBe(0)
    }
    expect(await count('bala', 'profiles')).toBe(1)
  })
  it('cannot write rows for someone else, or change or delete theirs', async () => {
    await expect(q('bala', `insert into public.discomfort_reports (id,user_id,kind,severity,started) values (gen_random_uuid(),$1,'hip','mild','now')`, [U.asha])).rejects.toThrow(/row-level security/)
    await expect(q('bala', `insert into public.exercise_sets (session_id,user_id,set_index) values ($1,$2,2)`, [W1, U.bala])).rejects.toThrow(/foreign key/)
    await q('bala', 'delete from public.workout_sessions')
    await q('bala', `update public.profiles set full_name='hacked'`)
    expect(await count('asha', 'workout_sessions')).toBe(1)
    expect((await q('asha', 'select full_name from public.profiles')).rows[0].full_name).toBe('asha')
  })
  it('saving the same workout twice stores it once, and another user cannot reuse the id', async () => {
    expect(await rpc('asha', 'save_workout($1)', [workout(W1)])).toBe('exists')
    for (const t of ['workout_sessions', 'exercise_sets', ...DETAIL]) expect(await count('asha', t), t).toBe(1)
    await expect(rpc('bala', 'save_workout($1)', [workout(W1)])).rejects.toThrow(/not available/)
  })
  it('a bad detail row cancels the whole save', async () => {
    const id = '10000000-0000-4000-8000-000000000002'
    await expect(rpc('asha', 'save_workout($1)', [workout(id, { observation_rows: [{ code: 'x', reps_seen: -1 }] })])).rejects.toThrow()
    expect(await count('asha', 'workout_sessions', `id='${id}'`)).toBe(0)
  })
  it('distance must say where it came from', async () => {
    await expect(rpc('asha', 'save_workout($1)', [workout('10000000-0000-4000-8000-000000000003', { distance_m: 5000 })])).rejects.toThrow(/check constraint/)
  })
  it('deleting the account removes all of its data', async () => {
    await db.query('delete from auth.users where id=$1', [U.asha])
    for (const t of ['workout_sessions', 'exercise_metrics', 'discomfort_reports', 'user_consents', 'user_settings']) expect(Number((await db.query<{ n: string }>(`select count(*) n from public.${t} where user_id=$1`, [U.asha])).rows[0].n), t).toBe(0)
  })
})

describe('roles', () => {
  it('a user cannot give themselves a role', async () => {
    await expect(q('asha', `update public.profiles set role='physiotherapist'`)).rejects.toThrow(/permission denied/)
    await expect(rpc('asha', `set_account_role('physiotherapist')`)).rejects.toThrow(/approval/)
    await expect(rpc('asha', `set_account_role('admin')`)).rejects.toThrow(/approval/)
    expect(await rpc('asha', `set_account_role('caregiver')`)).toBe('caregiver')
  })
  it('physiotherapist needs an administrator, who cannot review themselves', async () => {
    const id = await rpc('bala', `request_professional_verification('Bala K','Test Council','T-1')`)
    expect(await count('asha', 'professional_verifications')).toBe(0)
    await expect(rpc('bala', 'review_professional_verification($1,true)', [id])).rejects.toThrow(/administrators only/)
    await expect(q('bala', `update public.professional_verifications set status='approved'`)).rejects.toThrow(/permission denied/)
    expect(await count('admin', 'professional_verifications')).toBe(1)
    expect(await rpc('admin', 'review_professional_verification($1,true)', [id])).toBe('approved')
    expect((await q('bala', 'select role from public.profiles')).rows[0].role).toBe('physiotherapist')
    const own = await rpc('admin', `request_professional_verification('Admin A','Test Council','T-2')`)
    await expect(rpc('admin', 'review_professional_verification($1,true)', [own])).rejects.toThrow(/own request/)
  })
})

describe('care team access', () => {
  beforeEach(async () => {
    await rpc('asha', 'save_workout($1)', [workout(W1)])
  })
  it('gives nothing before the patient approves, and the code works once', async () => {
    const inv = (await rpc('asha', `create_invitation('caregiver')`)) as { id: string; code: string }
    await expect(q('asha', 'select invite_hash from public.caregiver_connections')).rejects.toThrow(/permission denied/)
    expect(await rpc('asha', 'accept_invitation($1)', [inv.code])).toBe('own_invitation')
    expect(await rpc('carer', 'accept_invitation($1)', [inv.code.toLowerCase()])).toBe('pending_approval')
    expect(await count('carer', 'workout_sessions')).toBe(0)
    expect(await rpc('bala', 'accept_invitation($1)', [inv.code])).toBe('invalid_code')
    await expect(rpc('carer', 'respond_to_connection($1,true)', [inv.id])).rejects.toThrow(/no pending/)
    await expect(q('carer', `update public.caregiver_connections set status='active'`)).rejects.toThrow(/permission denied/)
    await rpc('asha', 'respond_to_connection($1,true)', [inv.id])
    expect(await count('carer', 'workout_sessions')).toBe(1)
  })
  it('each permission opens only its own data, and check-ins and settings stay private', async () => {
    const id = await connect('asha', 'carer', 'caregiver')
    for (const t of DETAIL) expect(await count('carer', t), t).toBe(0)
    await rpc('asha', 'update_connection_permissions($1,false,true,false,false,false)', [id])
    expect(await count('carer', 'workout_sessions')).toBe(0)
    for (const t of DETAIL) expect(await count('carer', t), t).toBe(1)
    for (const t of ['voice_checkins', 'user_settings', 'user_consents', 'audit_log']) expect(await count('carer', t), t).toBe(0)
    expect(await count('carer', 'profiles')).toBe(1)
    expect(await count('bala', 'workout_sessions')).toBe(0)
    await expect(rpc('carer', 'update_connection_permissions($1,true,true,true,true,true)', [id])).rejects.toThrow(/not found/)
  })
  it('revoking access works at once and is logged for the patient', async () => {
    const id = await connect('asha', 'carer', 'caregiver')
    expect(await rpc('carer', 'open_patient_record($1)', [U.asha])).toBe('asha')
    await rpc('asha', 'end_connection($1)', [id])
    expect(await count('carer', 'workout_sessions')).toBe(0)
    await expect(rpc('carer', 'open_patient_record($1)', [U.asha])).rejects.toThrow(/no access/)
    const log = (await q('asha', 'select action from public.audit_log order by id')).rows.map((r) => r.action)
    expect(log).toEqual(['invitation_created', 'connection_requested', 'access_granted', 'record_opened', 'access_revoked'])
  })
  it('limits guesses of invitation codes', async () => {
    for (let i = 0; i < 10; i++) expect(await rpc('carer', `accept_invitation('000000000000')`)).toBe('invalid_code')
    expect(await rpc('carer', `accept_invitation('000000000000')`)).toBe('too_many_attempts')
  })
  it('alerts a caregiver only with both permissions, and hides alerts after revocation', async () => {
    const report = () => q('asha', `insert into public.discomfort_reports (id,user_id,kind,severity,started) values (gen_random_uuid(),$1,'knee','severe','now')`, [U.asha])
    const id = await connect('asha', 'carer', 'caregiver', { dis: true, notify: false })
    await report()
    expect(await count('carer', 'caregiver_alerts')).toBe(0)
    await rpc('asha', 'update_connection_permissions($1,true,false,true,false,true)', [id])
    await report()
    expect(await count('carer', 'caregiver_alerts')).toBe(1)
    expect(await count('asha', 'caregiver_alerts')).toBe(1)
    await q('carer', 'update public.caregiver_alerts set read_at=now()')
    await expect(q('carer', `update public.caregiver_alerts set status='failed'`)).rejects.toThrow(/permission denied/)
    await rpc('asha', 'end_connection($1)', [id])
    expect(await count('carer', 'caregiver_alerts')).toBe(0)
  })
})

describe('physiotherapists and plans', () => {
  const plan = '20000000-0000-4000-8000-000000000001'
  const addPlan = (who: Who, patient: Who, source: string) => q(who, `insert into public.exercise_plans (id,patient_id,created_by,source,title) values ($1,$2,$3,$4,'Plan')`, [plan, U[patient], U[who], source])
  const addItem = (who: Who) => q(who, `insert into public.plan_exercises (plan_id,exercise_id,sets,reps) values ($1,'squat',2,8)`, [plan])
  it('an unverified person cannot use a physiotherapist invitation', async () => {
    const inv = (await rpc('asha', `create_invitation('physiotherapist')`)) as { code: string }
    expect(await rpc('bala', 'accept_invitation($1)', [inv.code])).toBe('verification_required')
  })
  it('creates, approves and loses approval when the plan changes', async () => {
    await connect('asha', 'physio', 'physiotherapist', { plans: true })
    await addPlan('physio', 'asha', 'clinician')
    await addItem('physio')
    expect(await count('asha', 'exercise_plans')).toBe(0) // still a draft
    await expect(q('physio', 'update public.exercise_plans set approved_at=now()')).rejects.toThrow(/permission denied/)
    await rpc('physio', `approve_plan($1,'ok')`, [plan])
    expect((await q('asha', 'select approver_name,status from public.exercise_plans')).rows[0]).toEqual({ approver_name: 'physio', status: 'active' })
    expect(await count('asha', 'plan_exercises')).toBe(1)
    await addItem('physio')
    expect((await q('asha', 'select approved_at from public.exercise_plans')).rows[0].approved_at).toBeNull()
  })
  it('patients and caregivers cannot approve, and patients cannot fake a clinician plan', async () => {
    await expect(addPlan('asha', 'asha', 'clinician')).rejects.toThrow(/row-level security/)
    await addPlan('asha', 'asha', 'self')
    await addItem('asha')
    await expect(rpc('asha', 'approve_plan($1)', [plan])).rejects.toThrow(/verified physiotherapist/)
    await connect('asha', 'carer', 'caregiver', { plans: true })
    await q('asha', `update public.exercise_plans set status='active'`)
    expect(await count('carer', 'exercise_plans')).toBe(1)
    await expect(rpc('carer', 'approve_plan($1)', [plan])).rejects.toThrow(/verified physiotherapist/)
    await expect(addItem('carer')).rejects.toThrow(/row-level security/)
    await q('asha', 'delete from public.exercise_plans')
    expect(await count('asha', 'plan_exercises')).toBe(0)
  })
  it('a physiotherapist cannot reach unconnected patients, and loses access when the role is revoked', async () => {
    await expect(addPlan('physio', 'bala', 'clinician')).rejects.toThrow(/row-level security/)
    await connect('asha', 'physio', 'physiotherapist', { obs: true })
    const say = () => q('physio', `insert into public.physiotherapist_feedback (patient_id,physiotherapist_id,message) values ($1,$2,'Well done')`, [U.asha, U.physio])
    await expect(q('physio', `insert into public.physiotherapist_feedback (patient_id,physiotherapist_id,message) values ($1,$2,'x')`, [U.bala, U.physio])).rejects.toThrow(/row-level security/)
    await say()
    expect((await q('asha', 'select physiotherapist_name from public.physiotherapist_feedback')).rows[0].physiotherapist_name).toBe('physio')
    expect(await count('asha', 'notification_history', `kind='physio_feedback'`)).toBe(1)
    expect(await count('physio', 'movement_observations')).toBe(0)
    await rpc('asha', 'save_workout($1)', [workout(W1)])
    expect(await count('physio', 'movement_observations')).toBe(1)
    await rpc('admin', 'revoke_professional_role($1)', [U.physio])
    expect(await count('physio', 'movement_observations')).toBe(0)
    await expect(say()).rejects.toThrow(/row-level security/)
  })
})

describe('consent', () => {
  const add = () => q('asha', `insert into public.voice_checkins (id,user_id,fatigue,exertion,input_method,acoustic) values (gen_random_uuid(),$1,1,1,'voice','{"loudness_db":-30}')`, [U.asha])
  const set = (v: boolean) => q('asha', `insert into public.user_consents (user_id,consent_type,granted) values ($1,'voice_trends',$2)`, [U.asha, v])
  it('voice numbers need an active opt-in, and can be erased after withdrawal', async () => {
    await expect(add()).rejects.toThrow(/not active/)
    await set(true)
    await add()
    await set(false)
    await expect(add()).rejects.toThrow(/not active/)
    await q('asha', 'update public.voice_checkins set acoustic=null')
    expect(await count('asha', 'voice_checkins', 'acoustic is not null')).toBe(0)
  })
  it('consent history cannot be rewritten', async () => {
    await set(true)
    await expect(q('asha', 'update public.user_consents set granted=false')).rejects.toThrow(/permission denied/)
    await expect(q('asha', 'delete from public.user_consents')).rejects.toThrow(/permission denied/)
  })
})
