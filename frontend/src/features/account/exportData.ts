import { currentUid } from '../../lib/localStore'
import { getSupabase } from '../../lib/supabase'
import { readEmergencyLog } from '../emergency/emergencyLog'
import { getProfile } from '../profile/profileStore'
import { check } from './collection'
import { getPerson } from './personStore'
import { COLLECTIONS } from './sync'

/** Tables that hold the user's own data, and the column that says whose it is. */
export const OWN_TABLES: Record<string, string> = {
  profiles: 'id', user_settings: 'user_id', user_consents: 'user_id', workout_sessions: 'user_id', exercise_session_records: 'user_id', exercise_sets: 'user_id', exercise_metrics: 'user_id',
  movement_observations: 'user_id', discomfort_reports: 'user_id', voice_checkins: 'user_id', favourite_exercises: 'user_id', exercise_plans: 'patient_id', physiotherapist_feedback: 'patient_id',
  notification_history: 'user_id', professional_verifications: 'user_id', audit_log: 'subject_id',
}
const PAGE = 1000

/** Everything the app holds about the user, as one JSON document. Throws if any table could not be read, so an incomplete file is never offered as complete. */
export async function exportAllData(): Promise<string> {
  const out: Record<string, unknown> = {
    app: 'MoveGuard AI', exported_at: new Date().toISOString(),
    note: 'Movement observations are not a medical diagnosis. No video, images or voice recordings exist to export.',
    on_this_device: { person: getPerson(), profile: getProfile(), emergency_log: readEmergencyLog(), ...Object.fromEntries(Object.entries(COLLECTIONS).map(([k, c]) => [k, c.store.get().items])) },
  }
  const c = getSupabase()
  const uid = currentUid()
  if (c && uid) {
    const account: Record<string, unknown[]> = {}
    for (const [table, col] of Object.entries(OWN_TABLES)) {
      const rows: unknown[] = []
      for (let from = 0; ; from += PAGE) {
        const r = check(await c.from(table).select('*').eq(col, uid).range(from, from + PAGE - 1))
        rows.push(...((r.data ?? []) as unknown[]))
        if ((r.data ?? []).length < PAGE) break
      }
      account[table] = rows
    }
    const { data } = await c.rpc('my_connections')
    account.connections = (data ?? []) as unknown[]
    out.account = account
  }
  return JSON.stringify(out, null, 2)
}
