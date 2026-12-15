import type { SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { check } from '../account/collection'
import { getSupabase } from '../../lib/supabase'
import { fromRow, type DiscomfortReport } from '../assist/discomfort'
import type { WorkoutRecord } from '../workouts/types'

/** Connected care. Every read and write is checked again by the database rules; the app only hides what would be refused. */
export interface Connection {
  id: string
  patient_id: string
  member_id: string | null
  member_role: 'caregiver' | 'physiotherapist'
  status: 'invited' | 'pending_approval' | 'active' | 'declined' | 'revoked'
  other_name: string | null
  i_am_patient: boolean
  share_activity: boolean
  share_observations: boolean
  share_discomfort: boolean
  share_plans: boolean
  notify_discomfort: boolean
  invite_expires_at: string | null
  created_at: string
}
export const PERMISSIONS = ['activity', 'observations', 'discomfort', 'plans', 'notify'] as const
export type Permissions = Record<(typeof PERMISSIONS)[number], boolean>
export const permissionsOf = (c: Connection): Permissions => ({ activity: c.share_activity, observations: c.share_observations, discomfort: c.share_discomfort, plans: c.share_plans, notify: c.notify_discomfort })
export const permissionArgs = (p: Permissions) => ({ p_activity: p.activity, p_observations: p.observations, p_discomfort: p.discomfort, p_plans: p.plans, p_notify: p.notify && p.discomfort })

/** Loads something from the account. `failed` is separate from "nothing there", so an error never looks like an empty record. */
export function useRemote<T>(load: (c: SupabaseClient) => Promise<T>, key: string) {
  const [state, setState] = useState<{ key: string; data: T | null; failed: boolean }>({ key: '', data: null, failed: false })
  const [n, setN] = useState(0)
  useEffect(() => {
    const c = getSupabase()
    let off = false
    const run = c ? load(c) : Promise.reject(new Error('no account'))
    run.then(
      (data) => !off && setState({ key, data, failed: false }),
      () => !off && setState((s) => ({ key, data: s.key === key ? s.data : null, failed: true })),
    )
    return () => {
      off = true
    }
    // `load` is described completely by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, n])
  const current = state.key === key
  return { data: current ? state.data : null, failed: current && state.failed, loading: !current, reload: useCallback(() => setN((x) => x + 1), []) }
}

export const loadConnections = async (c: SupabaseClient) => (check(await c.rpc('my_connections')).data ?? []) as Connection[]
export const loadPatients = async (c: SupabaseClient) => (await loadConnections(c)).filter((x) => !x.i_am_patient)

export interface SharedSession { id: string; user_id: string; exercise: string; tracking: 'camera' | 'manual'; started_at: string; ended_at: string; duration_ms: number; reps: number; sets: number; target_reps: number | null; hold_ms: number | null; distance_m: number | string | null }
const COLUMNS = 'id,user_id,exercise,tracking,started_at,ended_at,duration_ms,reps,sets,target_reps,hold_ms,distance_m'

/** A workout as seen with "workouts and totals" permission only: no movement details, and it says so. */
const basic = (s: SharedSession): WorkoutRecord => ({
  id: s.id, exercise: s.exercise, pose: null, startedAt: s.started_at, endedAt: s.ended_at, durationMs: s.duration_ms, tracking: s.tracking, view: null, reps: s.reps, sideReps: null, holdMs: s.hold_ms, sets: s.sets,
  targetReps: s.target_reps, trackedShare: null, consistency: { score: null, parts: [], reason: null }, metrics: [], observations: [], repRecords: [], notCounted: 0, distanceM: s.distance_m === null ? null : Number(s.distance_m), note: '',
})

export async function loadSharedWorkouts(c: SupabaseClient, patient: string, details: boolean): Promise<WorkoutRecord[]> {
  const rows = (check(await c.from('workout_sessions').select(COLUMNS).eq('user_id', patient).order('started_at', { ascending: false }).limit(300)).data ?? []) as SharedSession[]
  if (!details) return rows.map(basic)
  const full = (check(await c.from('exercise_session_records').select('details').eq('user_id', patient).order('created_at', { ascending: false }).limit(300)).data ?? []) as { details: WorkoutRecord }[]
  const byId = new Map(full.map((f) => [f.details.id, f.details]))
  return rows.map((r) => byId.get(r.id) ?? basic(r))
}
export async function loadActivity(c: SupabaseClient, patients: string[]): Promise<SharedSession[]> {
  if (!patients.length) return []
  return (check(await c.from('workout_sessions').select(COLUMNS).in('user_id', patients).order('started_at', { ascending: false }).limit(60)).data ?? []) as SharedSession[]
}
export async function loadDiscomfort(c: SupabaseClient, patient: string): Promise<DiscomfortReport[]> {
  return ((check(await c.from('discomfort_reports').select('id,session_id,kind,body_area,severity,started,notes,reported_via,reported_at').eq('user_id', patient).order('reported_at', { ascending: false }).limit(100)).data ?? []) as Parameters<typeof fromRow>[0][]).map(fromRow)
}

export interface Alert { id: number; patient_id: string; created_at: string; read_at: string | null; report: DiscomfortReport | null }
export async function loadAlerts(c: SupabaseClient, me: string): Promise<Alert[]> {
  const rows = (check(await c.from('caregiver_alerts').select('id,patient_id,created_at,read_at,discomfort_report_id').eq('member_id', me).order('created_at', { ascending: false }).limit(100)).data ?? []) as (Omit<Alert, 'report'> & { discomfort_report_id: string | null })[]
  const ids = rows.map((r) => r.discomfort_report_id).filter((x): x is string => x !== null)
  const reports = ids.length ? ((check(await c.from('discomfort_reports').select('id,session_id,kind,body_area,severity,started,notes,reported_via,reported_at').in('id', ids)).data ?? []) as Parameters<typeof fromRow>[0][]).map(fromRow) : []
  return rows.map((r) => ({ ...r, report: reports.find((x) => x.id === r.discomfort_report_id) ?? null }))
}
export interface Feedback { id: number; physiotherapist_name: string; message: string; created_at: string }
export const loadFeedback = async (c: SupabaseClient, patient: string) => (check(await c.from('physiotherapist_feedback').select('id,physiotherapist_name,message,created_at').eq('patient_id', patient).order('created_at', { ascending: false }).limit(50)).data ?? []) as Feedback[]
