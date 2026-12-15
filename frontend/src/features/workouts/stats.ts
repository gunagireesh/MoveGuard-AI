import type { WorkoutRecord } from './types'

/** All numbers on Home and Progress come from here, from saved workouts only. Days are local calendar days. */
export interface Totals { workouts: number; minutes: number; reps: number }
export interface Bucket extends Totals { start: Date }
export type Period = 'day' | 'week' | 'month'

export const totals = (list: WorkoutRecord[]): Totals => ({
  workouts: list.length,
  minutes: Math.round(list.reduce((s, w) => s + w.durationMs, 0) / 60000),
  reps: list.reduce((s, w) => s + w.reps * (w.tracking === 'manual' ? Math.max(1, w.sets) : 1), 0),
})

export function startOf(period: Period, d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  if (period === 'week') x.setDate(x.getDate() - ((x.getDay() + 6) % 7)) // Monday
  if (period === 'month') x.setDate(1)
  return x
}
export function addPeriods(period: Period, d: Date, n: number): Date {
  return period === 'month' ? new Date(d.getFullYear(), d.getMonth() + n, 1) : new Date(d.getFullYear(), d.getMonth(), d.getDate() + n * (period === 'week' ? 7 : 1))
}
const COUNT: Record<Period, number> = { day: 7, week: 8, month: 6 }

/** The last 7 days, 8 weeks or 6 months, oldest first. Empty periods stay in as zero. */
export function buckets(list: WorkoutRecord[], period: Period, now = new Date()): Bucket[] {
  const first = startOf(period, now)
  return Array.from({ length: COUNT[period] }, (_, i) => {
    const start = addPeriods(period, first, i - COUNT[period] + 1)
    const end = addPeriods(period, start, 1)
    return { start, ...totals(list.filter((w) => inRange(w, start, end))) }
  })
}
export const inRange = (w: { startedAt: string }, from: Date, to: Date) => {
  const t = new Date(w.startedAt).getTime()
  return t >= from.getTime() && t < to.getTime()
}
/** Today and the six days before it. */
export const lastWeek = (list: WorkoutRecord[], now = new Date()) => list.filter((w) => inRange(w, addPeriods('day', startOf('day', now), -6), addPeriods('day', startOf('day', now), 1)))

/** Before/after numbers for two workouts of the same exercise. Only values both of them have. */
export function compare(a: WorkoutRecord, b: WorkoutRecord): { code: string; unit: string; before: number; after: number }[] {
  const rows: { code: string; unit: string; before: number; after: number }[] = []
  const add = (code: string, unit: string, x: number | null | undefined, y: number | null | undefined) => {
    if (typeof x === 'number' && typeof y === 'number') rows.push({ code, unit, before: x, after: y })
  }
  if (a.reps || b.reps) add('reps', '', a.reps, b.reps)
  add('hold', 's', a.holdMs === null ? null : Math.round(a.holdMs / 1000), b.holdMs === null ? null : Math.round(b.holdMs / 1000))
  add('minutes', 'min', Math.round(a.durationMs / 6000) / 10, Math.round(b.durationMs / 6000) / 10)
  add('consistency', '', a.consistency.score, b.consistency.score)
  if (a.view === b.view) for (const m of a.metrics) add(m.code, m.unit, m.value, b.metrics.find((x) => x.code === m.code)?.value)
  return rows
}
