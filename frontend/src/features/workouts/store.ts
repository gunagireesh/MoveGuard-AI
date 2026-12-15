import { currentUid, readJson, writeJson } from '../../lib/localStore'
import { newId, stableId } from '../../lib/ids'
import { check, Collection } from '../account/collection'
import { EXERCISES } from '../exercises/registry'
import { squatResult } from '../exercises/squat'
import type { ExerciseId, ObsCode } from '../exercises/types'
import { deleteHistoryEntry, readHistory, type HistoryEntry } from '../history/history'
import { findItem, itemFor } from '../library/catalogue'
import { consistencyOf } from './consistency'
import type { NewWorkout, WorkoutRecord } from './types'

/** English descriptions stored with observations, so exports and other tools can read them without this app. */
export type Describe = (code: ObsCode) => string
let describe: Describe = (c) => c
export const setObservationText = (d: Describe) => (describe = d)

const PAGE = 200
const category = (exercise: string) => findItem(exercise)?.category ?? 'full_body'

/** The payload of the save_workout() database function. */
export function toPayload(w: WorkoutRecord) {
  return {
    id: w.id, exercise: w.exercise, category: category(w.exercise), tracking: w.tracking,
    started_at: w.startedAt, ended_at: w.endedAt, duration_ms: Math.round(w.durationMs), reps: w.reps, sets: w.sets, target_reps: w.targetReps, hold_ms: w.holdMs,
    distance_m: w.distanceM, distance_source: w.distanceM === null ? null : 'user', source: w.legacyId ? 'device_import' : 'app',
    camera_view: w.view, tracked_share: w.trackedShare === null ? null : Math.round(w.trackedShare * 1000) / 1000, consistency_score: w.consistency.score,
    details: w,
    set_rows: w.sideReps
      ? (['left', 'right'] as const).map((side) => ({ set_index: 1, side, reps: w.sideReps![side], duration_ms: null }))
      : [{ set_index: 1, side: null, reps: w.reps, duration_ms: Math.round(w.durationMs) }],
    metric_rows: [
      ...w.metrics.map((m) => ({ rep_index: null, metric: m.code, value: m.value, unit: m.unit })),
      ...w.repRecords.flatMap((r) => r.values.map((m) => ({ rep_index: r.index, metric: m.code, value: m.value, unit: m.unit }))),
    ],
    observation_rows: w.observations.map((o) => ({ code: o.code, description: describe(o.code), reps_seen: o.seen, reps_total: o.total })),
  }
}

export const workouts = new Collection<WorkoutRecord>(
  'moveguard.workouts.v1',
  {
    upload: async (c, _uid, w) => {
      check(await c.rpc('save_workout', { payload: toPayload(w) }))
    },
    remove: async (c, id) => {
      check(await c.from('workout_sessions').delete().eq('id', id))
    },
    download: async (c, uid) => {
      const r = check(await c.from('exercise_session_records').select('details').eq('user_id', uid).order('created_at', { ascending: false }).limit(PAGE))
      const items = ((r.data ?? []) as { details: WorkoutRecord }[]).map((x) => x.details).filter((d) => d?.id && d.startedAt)
      return { items, complete: (r.data ?? []).length < PAGE }
    },
  },
  (w) => w.startedAt,
)

const iso = (d: Date) => d.toISOString()

export function fromSession(n: NewWorkout): WorkoutRecord {
  const def = EXERCISES[n.exercise as ExerciseId]
  const { squat, ...r } = n.result
  return {
    id: newId(), exercise: itemFor(n.exercise, n.pose ?? undefined)?.id ?? n.exercise, pose: n.pose,
    startedAt: iso(n.startedAt), endedAt: iso(new Date(n.startedAt.getTime() + n.durationMs)), durationMs: Math.round(n.durationMs),
    tracking: 'camera', view: n.view, reps: r.reps, sideReps: r.sideReps, holdMs: r.holdMs, sets: 1, targetReps: def.mode === 'reps' ? n.targetReps : null,
    trackedShare: r.trackedShare, consistency: consistencyOf(n.result, def.mode), metrics: r.metrics, observations: r.observations, repRecords: r.repRecords, notCounted: r.notCounted,
    distanceM: null, note: '', ...(squat ? { squat: { ...squat, durationMs: Math.round(n.durationMs) } } : {}),
  }
}

/** Nothing measured and only a few seconds long: started by mistake. */
export const isWorthSaving = (w: WorkoutRecord) => w.reps > 0 || (w.holdMs ?? 0) >= 2000 || (w.tracking === 'camera' ? w.durationMs >= 10000 && (w.trackedShare ?? 0) >= 0.2 : w.durationMs > 0)

export function manualWorkout(m: { exercise: string; startedAt: Date; durationMs: number; reps: number; sets: number; distanceM: number | null; note: string }): WorkoutRecord {
  return {
    id: newId(), exercise: m.exercise, pose: null, startedAt: iso(m.startedAt), endedAt: iso(new Date(m.startedAt.getTime() + m.durationMs)), durationMs: Math.round(m.durationMs),
    tracking: 'manual', view: null, reps: m.reps, sideReps: null, holdMs: null, sets: m.sets, targetReps: null, trackedShare: null,
    consistency: { score: null, parts: [], reason: 'not_measured' }, metrics: [], observations: [], repRecords: [], notCounted: 0, distanceM: m.distanceM, note: m.note.slice(0, 500),
  }
}

/** A session from the older squat-only history. */
export function fromLegacy(e: HistoryEntry, id: string): WorkoutRecord {
  const end = new Date(e.savedAt)
  const start = new Date(end.getTime() - e.summary.durationMs)
  const w = fromSession({ exercise: 'squat', pose: null, view: e.summary.view, startedAt: start, durationMs: e.summary.durationMs, targetReps: e.targetReps, result: squatResult(e.summary) })
  return { ...w, id, endedAt: iso(end), legacyId: e.id }
}

const CONVERTED = 'moveguard.historyConverted.v1'
/**
 * Signed out, older squat sessions on this device are added to the new list once. The original
 * history is kept as it is. When signed in nothing happens here: the user is asked first (see importDevice).
 */
export async function convertLegacyHistory() {
  if (currentUid()) return
  const done = new Set((readJson(CONVERTED) as string[] | undefined) ?? [])
  const todo = readHistory().filter((e) => !done.has(e.id))
  for (const e of todo) {
    const id = await stableId('device', e.id)
    if (currentUid()) return
    if (!workouts.all().some((w) => w.id === id) && !workouts.put(fromLegacy(e, id))) return
    done.add(e.id)
  }
  if (todo.length) writeJson(CONVERTED, [...done])
}

export function deleteWorkout(w: WorkoutRecord) {
  workouts.remove(w.id)
  if (w.legacyId && !currentUid()) deleteHistoryEntry(w.legacyId)
}
