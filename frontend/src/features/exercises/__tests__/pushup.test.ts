import { describe, expect, it } from 'vitest'
import { PushUpModule } from '../pushup'
import { JOINTS } from '../common'
import { hingeFigure, plankFigure, run, sideFigure, waves } from './figure'

const session = (reps: number, o: { low?: number; sag?: number; hands?: number } = {}) => {
  const a = new PushUpModule()
  const w = waves(reps)
  run(a, w.total, (t) => sideFigure(plankFigure(172 - (172 - (o.low ?? 85)) * w.q(t), o.sag, o.hands)))
  return a
}

describe('push-up', () => {
  it('counts full repetitions with no observations when the body is straight', () => {
    const r = session(5).finish()
    expect(r.reps).toBe(5)
    expect(r.observations).toEqual([])
    expect(r.repRecords[0].depth).toBeLessThan(100)
  })
  it('does not count shallow movements, and says why', () => {
    const a = session(3, { low: 130 })
    expect(a.finish().reps).toBe(0)
    expect(a.snapshot().miss).toEqual({ n: 3, code: 'too_shallow' })
  })
  it('tells sagging hips from lifted hips', () => {
    expect(session(3, { sag: 75 }).finish().observations[0]).toEqual({ code: 'body_sag', seen: 3, total: 3 })
    expect(session(3, { sag: -75 }).finish().observations[0]).toEqual({ code: 'hips_high', seen: 3, total: 3 })
  })
  it('notices hands far in front of the shoulders', () => {
    expect(session(2, { hands: 120, low: 50 }).finish().observations.map((o) => o.code)).toContain('hands_forward')
  })
  it('cancels a rep when tracking is lost in the middle', () => {
    const a = new PushUpModule()
    const w = waves(3)
    run(a, w.total, (t) => (t > 1000 && t < 2200 ? undefined : sideFigure(plankFigure(172 - 87 * w.q(t)))))
    expect(a.finish().reps).toBe(2)
    expect(a.finish().trackedShare).toBeLessThan(0.9)
  })
  it('does not count when standing, or when the arm is hidden', () => {
    const a = new PushUpModule()
    run(a, 3000, () => sideFigure(hingeFigure(0, 0)))
    expect(a.snapshot().issue).toBe('get_in_position')
    const b = new PushUpModule()
    run(b, 3000, () => sideFigure(plankFigure(170), [JOINTS.left.elbow, JOINTS.right.elbow]))
    expect(b.snapshot().issue).toBe('body_hidden')
    expect(b.finish().reps).toBe(0)
  })
})
