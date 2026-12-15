import { describe, expect, it } from 'vitest'
import type { RepResult, Result } from '../../exercises/types'
import { consistencyOf } from '../consistency'
import { buckets, compare, lastWeek, startOf, totals } from '../stats'
import { isWorthSaving, manualWorkout } from '../store'
import type { WorkoutRecord } from '../types'

const at = (iso: string, extra: Partial<WorkoutRecord> = {}): WorkoutRecord => ({ ...manualWorkout({ exercise: 'squat', startedAt: new Date(iso), durationMs: 600000, reps: 10, sets: 2, distanceM: null, note: '' }), ...extra })
const now = new Date(2026, 11, 15, 12)

describe('totals from saved workouts', () => {
  it('counts typed sets times reps, and camera reps once', () => {
    expect(totals([at('2026-12-14T10:00:00'), at('2026-12-14T11:00:00', { tracking: 'camera', reps: 7 })])).toEqual({ workouts: 2, minutes: 20, reps: 27 })
    expect(totals([])).toEqual({ workouts: 0, minutes: 0, reps: 0 })
  })
  it('puts workouts in local days, weeks from Monday, and months, keeping empty ones', () => {
    const list = [at('2026-12-15T00:00:00'), at('2026-12-14T23:59:00'), at('2026-11-30T10:00:00')]
    expect(buckets(list, 'day', now).map((b) => b.workouts)).toEqual([0, 0, 0, 0, 0, 1, 1])
    expect(startOf('week', now).getDate()).toBe(14)
    expect(buckets(list, 'week', now).at(-1)?.workouts).toBe(2)
    expect(buckets(list, 'month', now).map((b) => b.workouts)).toEqual([0, 0, 0, 0, 1, 2])
  })
  it('last week is today and six days before', () => {
    expect(lastWeek([at('2026-12-09T00:00:00'), at('2026-12-08T23:59:00')], now)).toHaveLength(1)
  })
  it('compares only what both workouts have', () => {
    const a = at('2026-12-14T10:00:00', { view: 'side', metrics: [{ code: 'depth', value: 80, unit: 'deg' } as never] })
    expect(compare(a, at('2026-12-15T10:00:00', { view: 'side' })).some((r) => r.code === 'depth')).toBe(false)
    const b = at('2026-12-15T10:00:00', { view: 'front', metrics: [{ code: 'depth', value: 90, unit: 'deg' } as never] })
    expect(compare(a, b).some((r) => r.code === 'depth')).toBe(false) // another camera side is not comparable
    expect(compare(a, { ...b, view: 'side' }).find((r) => r.code === 'depth')).toMatchObject({ before: 80, after: 90 })
  })
  it('does not save an empty camera picture as a workout', () => {
    const empty = at('2026-12-14T10:00:00', { tracking: 'camera', reps: 0, durationMs: 60000, trackedShare: 0 })
    expect(isWorthSaving(empty)).toBe(false)
    expect(isWorthSaving({ ...empty, trackedShare: 0.9 })).toBe(true)
    expect(isWorthSaving({ ...empty, reps: 1 })).toBe(true)
  })
})

const rep = (i: number, depth: number, durationMs = 2000, codes: string[] = []): RepResult => ({ index: i, side: null, startMs: 0, durationMs, depth, values: [], codes }) as unknown as RepResult
const result = (reps: RepResult[], trackedShare = 1): Result => ({ reps: reps.length, sideReps: null, holdMs: null, trackedShare, metrics: [], observations: [], repRecords: reps, notCounted: 0 }) as unknown as Result

describe('movement consistency', () => {
  it('is 100 for identical reps and lower for uneven ones', () => {
    expect(consistencyOf(result([rep(1, 90), rep(2, 90), rep(3, 90)]), 'reps').score).toBe(100)
    const uneven = consistencyOf(result([rep(1, 60, 1000, ['x']), rep(2, 100, 3000), rep(3, 80, 2000, ['x'])]), 'reps').score!
    expect(uneven).toBeLessThan(70)
    expect(uneven).toBeGreaterThanOrEqual(0)
  })
  it('gives no score without enough data, and says why', () => {
    expect(consistencyOf(result([rep(1, 90), rep(2, 90)]), 'reps')).toEqual({ score: null, parts: [], reason: 'few_reps' })
    expect(consistencyOf(result([rep(1, 90), rep(2, 90), rep(3, 90)], 0.4), 'reps').reason).toBe('tracking')
    expect(consistencyOf({ ...result([]), holdMs: 5000 }, 'hold').reason).toBe('short_hold')
    expect(consistencyOf(result([]), 'time').score).toBeNull()
  })
})
