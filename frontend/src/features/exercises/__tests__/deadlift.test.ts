import { describe, expect, it } from 'vitest'
import { DeadliftModule } from '../deadlift'
import { hingeFigure, run, sideFigure, waves } from './figure'

const session = (reps: number, trunk: number, knee: number, rest = 0) => {
  const a = new DeadliftModule()
  const w = waves(reps, 2400, 1200)
  run(a, w.total, (t) => sideFigure(hingeFigure(w.q(t) > 0 ? trunk * w.q(t) : rest, knee * w.q(t))))
  return a.finish()
}

describe('deadlift (hip hinge)', () => {
  it('counts hinges and reports trunk lean, with nothing else to say', () => {
    const r = session(4, 75, 25)
    expect(r.reps).toBe(4)
    expect(r.observations).toEqual([])
    expect(r.metrics.find((m) => m.code === 'trunk_lean')?.value).toBeGreaterThan(65)
  })
  it('notices very bent knees', () => {
    expect(session(3, 60, 100).observations[0]).toEqual({ code: 'squatty_hinge', seen: 3, total: 3 })
  })
  it('does not count a squat with an upright chest as a hinge', () => {
    expect(session(3, 25, 110).reps).toBe(0)
  })
  it('notices leaning back at the top', () => {
    expect(session(3, 75, 20, -18).observations.map((o) => o.code)).toContain('lean_back')
  })
  it('does not count a small bow', () => {
    const r = session(3, 40, 0)
    expect(r.reps).toBe(0)
    expect(r.notCounted).toBe(3)
  })
})
