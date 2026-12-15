import { translate } from '../../i18n'
import type { Key } from '../../i18n/en'
import type { Metric } from '../exercises/types'
import { itemName } from '../library/names'
import type { WorkoutRecord } from '../workouts/types'

/** Files are in English so that a spreadsheet or a clinician anywhere can read them. */
export const en = (key: Key, vars?: Record<string, string | number>) => translate('en', key, vars)
export const enCode = (prefix: string, code: string) => translate('en', `${prefix}.${code}` as Key)
export const enName = (id: string) => itemName(en, id)

/** Quotes a cell. Text the user typed can never be run as a formula by a spreadsheet. */
export function cell(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : ''
  const s = /^[=+\-@\t\r]/.test(String(v)) ? `'${String(v)}` : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
const unit = (m: Metric) => (m.unit ? ` (${m.unit})` : '')
const NOTE = 'MoveGuard AI. Movement observations, not a diagnosis.'

/** One line per workout. */
export function workoutsCsv(list: WorkoutRecord[]): string {
  return toCsv([
    ['Date', 'Exercise', 'Recorded by', 'Duration (s)', 'Reps', 'Sets', 'Hold (s)', 'Distance (m)', 'Target reps', 'Body tracked (%)', 'Movement consistency (0-100)', 'Movement observations', 'Note'],
    ...list.map((w) => [
      w.startedAt, enName(w.exercise), w.tracking === 'camera' ? 'camera' : 'typed by the user', Math.round(w.durationMs / 1000), w.reps, w.sets, w.holdMs === null ? '' : Math.round(w.holdMs / 1000), w.distanceM, w.targetReps,
      w.trackedShare === null ? '' : Math.round(w.trackedShare * 100), w.consistency.score ?? 'insufficient data', w.observations.map((o) => `${enCode('obs', o.code)} (${o.seen} of ${o.total})`).join('; '), w.note,
    ]),
    [],
    [NOTE],
  ])
}

/** One workout, with a line per counted repetition. */
export function workoutCsv(w: WorkoutRecord): string {
  const cols = [...new Map(w.repRecords.flatMap((r) => r.values).map((m) => [m.code, m])).values()]
  return toCsv([
    [NOTE],
    ['Exercise', enName(w.exercise)],
    ['Started', w.startedAt],
    ['Recorded by', w.tracking === 'camera' ? 'camera' : 'typed by the user'],
    ['Duration (s)', Math.round(w.durationMs / 1000)],
    ['Reps', w.reps],
    ...(w.sideReps ? [['Left', w.sideReps.left], ['Right', w.sideReps.right]] : []),
    ...(w.holdMs !== null ? [['Hold (s)', Math.round(w.holdMs / 1000)]] : []),
    ...(w.distanceM ? [['Distance typed by the user (m)', w.distanceM]] : []),
    ['Movements not counted', w.notCounted],
    ['Movement consistency (0-100)', w.consistency.score ?? 'insufficient data'],
    ...w.metrics.map((m) => [`${enCode('metric', m.code)}${unit(m)}`, m.value]),
    [],
    ['Observation', 'Seen in', 'Out of'],
    ...w.observations.map((o) => [enCode('obs', o.code), o.seen, o.total]),
    ...(w.repRecords.length
      ? [[], ['Rep', 'Side', 'Duration (s)', ...cols.map((m) => `${enCode('metric', m.code)}${unit(m)}`), 'Observations'],
          ...w.repRecords.map((r) => [r.index, r.side ?? '', Math.round(r.durationMs / 100) / 10, ...cols.map((c) => r.values.find((v) => v.code === c.code)?.value), r.codes.map((c) => enCode('obs', c)).join('; ')])]
      : []),
  ])
}
