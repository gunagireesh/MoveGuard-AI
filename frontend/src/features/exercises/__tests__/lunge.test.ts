import { describe, expect, it } from 'vitest'
import { JOINTS } from '../common'
import { LungeModule } from '../lunge'
import { lungeFigure, run, waves } from './figure'

const session = (reps: number, o: { step?: number; lean?: number; deep?: number; deepRight?: number; alternate?: boolean } = {}) => {
  const a = new LungeModule()
  const w = waves(reps)
  run(a, w.total, (t) => {
    const side = o.alternate && Math.floor(t / 2300) % 2 ? 'right' : 'left'
    return lungeFigure(w.q(t), side, { ...o, deep: side === 'right' ? (o.deepRight ?? o.deep) : o.deep })
  })
  return a
}

describe('lunge', () => {
  it('counts each leg separately', () => {
    const r = session(6, { alternate: true }).finish()
    expect(r.reps).toBe(6)
    expect(r.sideReps).toEqual({ left: 3, right: 3 })
    expect(r.observations).toEqual([])
  })
  it('does not count a squat (no step) or a shallow dip', () => {
    const squat = session(3, { step: 10 })
    expect(squat.finish().reps).toBe(0)
    expect(squat.snapshot().miss?.code).toBe('step_longer')
    expect(session(3, { deep: 45 }).finish().reps).toBe(0)
  })
  it('notices a forward lean', () => {
    expect(session(3, { lean: 45 }).finish().observations.map((o) => o.code)).toContain('trunk_forward')
  })
  it('compares the two legs only when both have at least 3 reps', () => {
    expect(session(6, { alternate: true, deep: 95, deepRight: 70 }).finish().observations.map((o) => o.code)).toContain('side_difference')
    expect(session(4, { alternate: true, deep: 95, deepRight: 70 }).finish().observations.map((o) => o.code)).not.toContain('side_difference')
  })
  it('counts nothing when one leg is hidden', () => {
    const a = new LungeModule()
    const w = waves(3)
    run(a, w.total, (t) => {
      const f = lungeFigure(w.q(t), 'left')
      f[JOINTS.right.knee].visibility = 0.2
      return f
    })
    expect(a.finish().reps).toBe(0)
    expect(a.snapshot().issue).toBe('body_hidden')
  })
})
