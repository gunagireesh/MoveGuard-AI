import { describe, expect, it } from 'vitest'
import { Milestones } from '../milestones'

/** Plays reps 1..n one by one, and returns the message for each repetition (or null). */
function reps(m: Milestones, n: number, clean = true) {
  return Array.from({ length: n }, (_, i) => m.onReps(i + 1, clean))
}

describe('repetition milestones', () => {
  it('praises every two counted repetitions, and not before', () => {
    const got = reps(new Milestones(0), 4)
    expect(got[0]).toBeNull()
    expect(got[1]).toBe('coach.p1')
    expect(got[2]).toBeNull()
    expect(got[3]).toBe('coach.p2')
  })

  it('uses a different praise phrase at each milestone', () => {
    const got = reps(new Milestones(0), 8).filter(Boolean)
    expect(got).toEqual(['coach.p1', 'coach.p2', 'coach.p3', 'coach.p4'])
  })

  it('never calls a poor repetition perfect', () => {
    const got = reps(new Milestones(0), 2, false)
    expect(got[1]).toBe('coach.counted')
  })

  it('says "two more" exactly once, when two repetitions remain', () => {
    const got = reps(new Milestones(5), 4)
    expect(got.filter((g) => g === 'coach.two1')).toHaveLength(1)
    expect(got[2]).toBe('coach.two1') // after 3 of 5
  })

  it('does not say "two more" when no target is set', () => {
    expect(reps(new Milestones(0), 10).includes('coach.two1')).toBe(false)
  })

  it('does not say "two more" at the start of a target of two', () => {
    expect(new Milestones(2).onReps(0, true)).toBeNull()
  })

  it('says the target message once, when the target is reached', () => {
    const got = reps(new Milestones(4), 6)
    expect(got.filter((g) => g === 'coach.done')).toHaveLength(1)
    expect(got[3]).toBe('coach.done')
  })

  it('gives "two more" priority over praise on the same repetition', () => {
    // target 6: after 4 reps there are two left, and 4 is also a praise point.
    const m = new Milestones(6)
    expect(reps(m, 4)[3]).toBe('coach.two1')
  })

  it('does nothing when the count does not go up', () => {
    const m = new Milestones(0)
    m.onReps(2, true)
    expect(m.onReps(2, true)).toBeNull()
  })
})
