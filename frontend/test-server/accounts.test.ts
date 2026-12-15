/** The app's own sync, import and export code against the real migrations, through the real supabase-js client. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryStorage } from '../src/test/memoryStorage'
// @ts-expect-error plain JavaScript test helper
import { startServer } from './supabaseTestServer.mjs'

vi.stubGlobal('localStorage', new MemoryStorage())
const { setScope } = await import('../src/lib/localStore')
const { setSupabaseForTests, makeClient, isSecretKey } = await import('../src/lib/supabase')
const { getSyncStatus, syncNow } = await import('../src/features/account/sync')
const { manualWorkout, workouts, fromLegacy } = await import('../src/features/workouts/store')
const { discomfort, newReport } = await import('../src/features/assist/discomfort')
const { checkins, removeAcoustic } = await import('../src/features/checkin/store')
const { favourites, toggleFavourite } = await import('../src/features/library/favourites')
const { plans, newPlan } = await import('../src/features/plans/store')
const { personStore, updatePerson } = await import('../src/features/account/personStore')
const profile = await import('../src/features/profile/profileStore')
const { findDeviceData, importDeviceData } = await import('../src/features/account/importDevice')
const { exportAllData, OWN_TABLES } = await import('../src/features/account/exportData')
const { addToHistory, readHistory } = await import('../src/features/history/history')
const { toProblem } = await import('../src/features/auth/authContext')
const { EXERCISES } = await import('../src/features/exercises/registry')
const { makePose, squatSchedule, W, H } = await import('../src/features/squat/__tests__/poseFixtures')
const { SquatAnalyzer } = await import('../src/features/squat/analyzer')

let server: { url: string; db: { query: (q: string, v?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> }; mails: { link: string }[]; setOffline: (v: boolean) => void; close: () => Promise<void> }
let n = 0
const PW = 'test-pass-1234'
const client = () => createClient(server.url, 'sb_publishable_test', { db: { retry: false }, auth: { persistSession: false, autoRefreshToken: false } })

async function account(name = 'Test User') {
  const c = client()
  const email = `user${++n}@example.test`
  const { data, error } = await c.auth.signUp({ email, password: PW, options: { data: { full_name: name, age: 30, language: 'ta' } } })
  if (error) throw error
  return { c, email, uid: data.user!.id }
}
/** Same account on a new, empty device. */
function newDevice(c: SupabaseClient, uid: string) {
  vi.stubGlobal('localStorage', new MemoryStorage())
  setScope(null)
  for (const s of [workouts, discomfort, checkins, favourites, plans]) s.store.reset()
  personStore.reset()
  profile.resetProfileForTests()
  setSupabaseForTests(c)
  setScope(uid)
}
const squats = (extra = {}) => ({ ...manualWorkout({ exercise: 'squat', startedAt: new Date('2026-12-14T10:00:00Z'), durationMs: 60000, reps: 10, sets: 1, distanceM: null, note: '' }), ...extra })
const count = async (t: string) => Number((await server.db.query(`select count(*) n from public.${t}`)).rows[0].n)

beforeAll(async () => {
  server = await startServer({ port: 0, log: () => {} })
}, 60000)
afterAll(() => server.close())
beforeEach(() => {
  server.setOffline(false)
  vi.stubGlobal('localStorage', new MemoryStorage())
  setScope(null)
})

describe('accounts', () => {
  it('registers with the chosen profile, and explains sign-in problems', async () => {
    const { c, email, uid } = await account('Asha Test')
    newDevice(c, uid)
    expect(await syncNow()).toBe(true)
    expect(personStore.get()).toMatchObject({ fullName: 'Asha Test', age: 30, language: 'ta', role: 'patient', dirty: false })

    const bad = await client().auth.signInWithPassword({ email, password: 'wrong-pass' })
    expect(toProblem(bad.error!)).toBe('invalid')
    expect(toProblem((await client().auth.signUp({ email, password: PW })).error!)).toBe('exists')
    expect(toProblem((await client().auth.signUp({ email: 'new@example.test', password: 'short' })).error!)).toBe('weak')
    server.setOffline(true)
    expect(toProblem((await client().auth.signInWithPassword({ email, password: PW })).error!)).toBe('network')
  })
  it('resets a password through the e-mailed link', async () => {
    const { email } = await account()
    await client().auth.resetPasswordForEmail(email, { redirectTo: 'http://localhost:5173/auth/reset' })
    const hash = new URLSearchParams(new URL(server.mails.at(-1)!.link).hash.slice(1))
    expect(hash.get('type')).toBe('recovery')
    const c = client()
    await c.auth.setSession({ access_token: hash.get('access_token')!, refresh_token: hash.get('refresh_token')! })
    expect((await c.auth.updateUser({ password: 'another-pass-99' })).error).toBeNull()
    expect((await client().auth.signInWithPassword({ email, password: PW })).error).not.toBeNull()
    expect((await client().auth.signInWithPassword({ email, password: 'another-pass-99' })).error).toBeNull()
  })
  it('refuses to start with a secret key in the browser', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const jwt = `x.${btoa(JSON.stringify({ role: 'service_role' }))}.y`
    expect(isSecretKey(jwt)).toBe(true)
    expect(makeClient('https://example.test', 'sb_secret_abc')).toBeNull()
    expect(makeClient('https://example.test', jwt)).toBeNull()
    expect(makeClient('', '')).toBeNull()
    expect(makeClient('https://example.test', 'sb_publishable_abc')).not.toBeNull()
    spy.mockRestore()
  })
})

describe('sync', () => {
  it('works offline, then sends once, and another device gets the same data', async () => {
    const { c, uid } = await account()
    newDevice(c, uid)
    server.setOffline(true)
    const w = squats()
    expect(workouts.put(w)).toBe(true)
    discomfort.put(newReport({ sessionId: w.id, kind: 'knee', bodyArea: '', severity: 'mild', started: 'now', notes: 'test', via: 'button' }))
    toggleFavourite('plank')
    expect(await syncNow()).toBe(false)
    expect(getSyncStatus()).toMatchObject({ unsent: 3, problem: true })
    expect(workouts.all()).toHaveLength(1)

    server.setOffline(false)
    expect(await syncNow()).toBe(true)
    expect(await syncNow()).toBe(true)
    expect(getSyncStatus()).toMatchObject({ unsent: 0, rejected: 0, problem: false })
    expect((await c.from('workout_sessions').select('*')).data).toHaveLength(1)

    newDevice(c, uid)
    expect(workouts.all()).toHaveLength(0)
    await syncNow()
    expect(workouts.all()).toEqual([w])
    expect(discomfort.all()[0]).toMatchObject({ kind: 'knee', sessionId: w.id })
    expect(favourites.all().map((f) => f.id)).toEqual(['plank'])

    workouts.remove(w.id)
    await syncNow()
    expect((await c.from('workout_sessions').select('id')).data).toHaveLength(0)
    expect(workouts.all()).toHaveLength(0)
  })
  it('stores a real analyzer result and reads it back unchanged', async () => {
    const { c, uid } = await account()
    newDevice(c, uid)
    const { fromSession } = await import('../src/features/workouts/store')
    const a = EXERCISES.squat.create('side', 0)
    const s = squatSchedule(5)
    for (let t = 0; t <= s.total; t += 33) a.push(makePose({ q: s.q(t), view: 'side', trunkScale: 1.4 }), t, W, H)
    const w = fromSession({ exercise: 'squat', pose: null, view: 'side', startedAt: new Date(), durationMs: s.total, targetReps: 5, result: a.finish(s.total) })
    expect(w.consistency.score).toBeGreaterThan(50)
    workouts.put(w)
    expect(await syncNow()).toBe(true)
    expect(workouts.store.get().items[0].sync).toBe('synced')
    const obs = (await c.from('movement_observations').select('code,reps_seen')).data
    expect(obs).toContainEqual({ code: 'trunk_forward', reps_seen: 5 })
    newDevice(c, uid)
    await syncNow()
    expect(workouts.all()[0]).toEqual(JSON.parse(JSON.stringify(w)))
  })
  it('keeps refused data on the device instead of losing it', async () => {
    const { c, uid } = await account()
    newDevice(c, uid)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    workouts.put(squats({ reps: 999999 }))
    workouts.put(squats())
    await syncNow()
    expect(workouts.store.get().items.map((i) => i.sync).sort()).toEqual(['rejected', 'synced'])
    await syncNow()
    expect(workouts.all()).toHaveLength(2)
    expect(getSyncStatus().rejected).toBe(1)
    warn.mockRestore()
  })
  it('syncs settings, contact and consents, and keeps the consent history', async () => {
    const { c, uid } = await account()
    newDevice(c, uid)
    await syncNow()
    profile.saveContact({ name: 'Test Contact', relationship: 'Friend', countryCode: '+91', number: '9000000001', phone: '+919000000001' })
    profile.updateConsents({ contactInEmergency: true, shareWorkoutDataWithAI: true })
    profile.updateSettings({ targetReps: 15 })
    updatePerson({ goal: 'strength', heightCm: 170.5 })
    expect(await syncNow()).toBe(true)
    profile.updateConsents({ shareWorkoutDataWithAI: false })
    await syncNow()
    const rows = (await c.from('user_consents').select('consent_type,granted').order('id')).data
    expect(rows!.filter((r) => r.consent_type === 'ai_workout_data').map((r) => r.granted)).toEqual([true, false])

    newDevice(c, uid)
    await syncNow()
    expect(profile.getProfile().contact?.phone).toBe('+919000000001')
    expect(profile.getProfile().consents).toMatchObject({ contactInEmergency: true, shareWorkoutDataWithAI: false })
    expect(profile.getProfile().settings.targetReps).toBe(15)
    expect(personStore.get()).toMatchObject({ goal: 'strength', heightCm: 170.5 })
  })
  it('stores voice numbers only with consent, and removes them when it is withdrawn', async () => {
    const { c, uid } = await account()
    newDevice(c, uid)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const k = { id: crypto.randomUUID(), at: new Date().toISOString(), fatigue: 3, exertion: 4, discomfortNote: '', comment: '', method: 'voice' as const, acoustic: { loudnessDb: -20, pauseShare: 0.2, pitchHz: null, seconds: 20 } }
    checkins.put(k)
    await syncNow()
    expect(checkins.store.get().items[0].sync).toBe('rejected')
    profile.updateConsents({ voiceTrends: true })
    checkins.put(k)
    await syncNow()
    expect((await c.from('voice_checkins').select('acoustic')).data).toHaveLength(1)
    profile.updateConsents({ voiceTrends: false })
    removeAcoustic()
    await syncNow()
    expect((await c.from('voice_checkins').select('acoustic')).data).toEqual([{ acoustic: null }])
    warn.mockRestore()
  })
  it('saves a plan with its exercises and replaces them on edit', async () => {
    const { c, uid } = await account()
    newDevice(c, uid)
    const item = { exerciseId: 'squat', sets: 3, reps: 10, holdSeconds: null, daysPerWeek: 3, notes: '' }
    const p = newPlan({ title: 'Legs', items: [item, { ...item, exerciseId: 'lunge' }] })
    plans.put(p)
    expect(await syncNow()).toBe(true)
    plans.put({ ...p, title: 'Legs 2', items: [item] })
    await syncNow()
    newDevice(c, uid)
    await syncNow()
    expect(plans.all()).toHaveLength(1)
    expect(plans.all()[0]).toMatchObject({ title: 'Legs 2', status: 'active', approval: null, items: [item] })
  })
  it('never mixes two accounts on one device', async () => {
    const a = await account(), b = await account()
    newDevice(a.c, a.uid)
    workouts.put(squats())
    setSupabaseForTests(b.c)
    setScope(b.uid)
    expect(workouts.all()).toEqual([])
    await syncNow()
    expect((await b.c.from('workout_sessions').select('id')).data).toEqual([])
    setSupabaseForTests(a.c)
    setScope(a.uid)
    expect(workouts.all()).toHaveLength(1)
  })
})

describe('import from this device', () => {
  const legacy = () => {
    const a = new SquatAnalyzer('front', 0)
    const s = squatSchedule(3)
    for (let t = 0; t <= s.total; t += 33) a.push(makePose({ q: s.q(t), view: 'front' }), t, W, H)
    return a.finish(s.total)
  }
  it('copies only after a yes, never twice, and keeps the originals', async () => {
    setScope(null)
    for (const s of [workouts, discomfort, checkins, favourites, plans]) s.store.reset()
    addToHistory(legacy(), 10)
    const local = squats()
    workouts.put(local)
    discomfort.put(newReport({ sessionId: local.id, kind: 'back', bodyArea: '', severity: 'mild', started: 'now', notes: '', via: 'button' }))
    profile.saveContact({ name: 'Device Contact', relationship: 'Friend', countryCode: '+91', number: '9000000002', phone: '+919000000002' })
    profile.updateConsents({ contactInEmergency: true })

    const { c, uid } = await account()
    setSupabaseForTests(c)
    setScope(uid)
    await syncNow()
    expect(workouts.all()).toEqual([])
    expect(await findDeviceData()).toMatchObject({ workouts: 2, discomfort: 1, contact: true })

    expect(await importDeviceData()).toEqual({ ok: true, workouts: 2 })
    expect(await syncNow()).toBe(true)
    expect(await importDeviceData()).toEqual({ ok: true, workouts: 2 })
    expect(await syncNow()).toBe(true)
    expect((await c.from('workout_sessions').select('id')).data).toHaveLength(2)
    expect((await c.from('discomfort_reports').select('session_id')).data![0].session_id).not.toBeNull()
    expect(profile.getProfile().contact?.name).toBe('Device Contact')
    expect(profile.getProfile().consents.contactInEmergency).toBe(false)

    setScope(null)
    expect(workouts.all()).toEqual([local])
    expect(readHistory()).toHaveLength(1)
  })
  it('keeps older squat sessions complete', () => {
    const summary = legacy()
    const w = fromLegacy({ id: 'x', savedAt: '2026-12-01T10:00:00.000Z', targetReps: 10, summary }, crypto.randomUUID())
    expect(w).toMatchObject({ reps: 3, exercise: 'squat', legacyId: 'x', endedAt: '2026-12-01T10:00:00.000Z' })
    expect(w.squat?.repRecords).toEqual(summary.repRecords)
  })
})

describe('export and deletion', () => {
  it('exports every table with user data, and deleting the account removes every row', async () => {
    const tables = (await server.db.query(`select table_name, column_name from information_schema.columns where table_schema = 'public' and column_name in ('user_id','patient_id','subject_id')`)).rows
    const covered = new Set([...Object.keys(OWN_TABLES), 'caregiver_connections', 'caregiver_alerts', 'plan_exercises'])
    for (const t of tables) expect(covered.has(String(t.table_name)), String(t.table_name)).toBe(true)

    const { c, uid } = await account('Export Me')
    newDevice(c, uid)
    const before = await count('workout_sessions')
    workouts.put(squats())
    await syncNow()
    const data = JSON.parse(await exportAllData())
    expect(Object.keys(data.account)).toEqual(expect.arrayContaining(Object.keys(OWN_TABLES)))
    expect(data.account.workout_sessions).toHaveLength(1)
    expect(data.account.profiles[0].full_name).toBe('Export Me')

    const r = await fetch(`${server.url}/auth/v1/admin/users/${uid}`, { method: 'DELETE', headers: { apikey: 'sb_secret_test' } })
    expect(r.ok).toBe(true)
    expect(await count('workout_sessions')).toBe(before)
    expect((await server.db.query('select 1 from public.audit_log where subject_id = $1', [uid])).rows).toHaveLength(0)
  })
  it('does not offer an incomplete export', async () => {
    const { c, uid } = await account()
    newDevice(c, uid)
    server.setOffline(true)
    await expect(exportAllData()).rejects.toThrow()
  })
})

describe('alerts and shared records', () => {
  it('writes down what really happened to an alert, with the phone number masked', async () => {
    const a = await account()
    newDevice(a.c, a.uid)
    const { recordAlert } = await import('../src/features/emergency/recordAlert')
    const phone = '+919876543210'
    for (const reason of ['manual_sos', 'no_response', 'discomfort_report'] as const)
      for (const status of ['accepted_by_provider', 'mock_not_sent', 'failed', 'manual_sms'] as const) await recordAlert({ status, message: 'test' } as never, reason, phone)
    const { data } = await a.c.from('notification_history').select('status,recipient,kind')
    expect(data).toHaveLength(12)
    expect(JSON.stringify(data)).not.toContain('98765')
    expect(new Set(data!.map((d) => d.status))).toEqual(new Set(['accepted_by_provider', 'mock_not_sent', 'failed', 'not_configured']))
  })

  it('a caregiver sees totals without movement details unless those are shared too', async () => {
    const patient = await account('Patient')
    const helper = await account('Helper')
    newDevice(patient.c, patient.uid)
    workouts.put(squats({ metrics: [{ code: 'depth', value: 80, unit: 'deg' }] }))
    expect(await syncNow()).toBe(true)
    const care = await import('../src/features/care/api')
    const all = { activity: true, observations: false, discomfort: false, plans: false, notify: false }
    const invite = await patient.c.rpc('create_invitation', { p_role: 'caregiver', ...care.permissionArgs(all) })
    expect(invite.error).toBeNull()
    const code = (invite.data as { code: string }).code
    expect((await helper.c.rpc('accept_invitation', { p_code: code })).error).toBeNull()
    expect(await care.loadSharedWorkouts(helper.c, patient.uid, false)).toHaveLength(0) // not approved yet
    const [link] = await care.loadConnections(patient.c)
    expect((await patient.c.rpc('respond_to_connection', { p_connection: link.id, p_approve: true })).error).toBeNull()
    const [seen] = await care.loadSharedWorkouts(helper.c, patient.uid, true)
    expect(seen.reps).toBe(10)
    expect(seen.metrics).toEqual([])
  })
})
