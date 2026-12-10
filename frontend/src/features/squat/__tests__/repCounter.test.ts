import { describe, expect, it } from 'vitest'
import { RepCounter, type RepEvent } from '../repCounter'
import { FRAME_MS, seeded, squatSchedule } from './poseFixtures'

const STANDING = 300 // px of hip height above the ankles

/** Hip height for a squat depth q, using the same stick-figure geometry as the fixtures. */
function hipHeight(q: number) {
  const rad = (d: number) => (d * Math.PI) / 180
  return 150 * Math.cos(rad(35 * q)) + 150 * Math.cos(rad(95 * q))
}

function run(sequence: (t: number) => number | null, total: number) {
  const c = new RepCounter()
  const events: RepEvent[] = []
  const phases = new Set<string>()
  for (let t = 0; t <= total; t += FRAME_MS) {
    events.push(...c.update(sequence(t), t))
    phases.add(c.phase)
  }
  return { c, events, phases }
}

describe('RepCounter', () => {
  it('counts five consecutive full squats exactly five times', () => {
    const { q, total } = squatSchedule(5)
    const { c, events, phases } = run((t) => hipHeight(q(t)), total)
    expect(c.count).toBe(5)
    expect(events.filter((e) => e.type === 'rep')).toHaveLength(5)
    expect(c.phase).toBe('standing')
    for (const p of ['standing', 'descending', 'bottom', 'ascending']) expect(phases.has(p)).toBe(true)
  })

  it('does not double count with noisy landmarks (±3 px jitter)', () => {
    const rand = seeded(7)
    const { q, total } = squatSchedule(5)
    const { c } = run((t) => hipHeight(q(t)) + (rand() * 2 - 1) * 3, total)
    expect(c.count).toBe(5)
  })

  it('counts fast squats too (0.5 s down, 0.5 s up, no pause)', () => {
    const { q, total } = squatSchedule(5, 1, { down: 500, up: 500, hold: 0, stand: 500 })
    const { c } = run((t) => hipHeight(q(t)), total)
    expect(c.count).toBe(5)
  })

  it('treats small bounces at the bottom as one rep', () => {
    const { q, total } = squatSchedule(1, 1, { hold: 1500 })
    const bounce = (t: number) => {
      const base = hipHeight(q(t))
      return q(t) > 0.95 ? base + 8 * Math.sin(t / 60) : base
    }
    const { c } = run(bounce, total)
    expect(c.count).toBe(1)
  })

  it('does not count shallow movements', () => {
    const { q, total } = squatSchedule(3, 0.45)
    const { c, events } = run((t) => hipHeight(q(t)), total)
    expect(c.count).toBe(0)
    expect(events.filter((e) => e.type === 'shallow')).toHaveLength(3)
  })

  it('cancels a rep when tracking is lost mid-rep, and keeps counting afterwards', () => {
    const { q, total } = squatSchedule(3)
    // Lose the body for 1 s during the second squat (cycle = 3100 ms).
    const seq = (t: number) => (t > 3100 + 1400 && t < 3100 + 2400 ? null : hipHeight(q(t)))
    const { c, events } = run(seq, total)
    expect(events.some((e) => e.type === 'cancelled' && e.reason === 'tracking-lost')).toBe(true)
    expect(c.count).toBe(2)
  })

  it('ignores a single dropped frame (grace period)', () => {
    const { q, total } = squatSchedule(2)
    let i = 0
    const seq = (t: number) => (i++ % 40 === 20 ? null : hipHeight(q(t)))
    const { c } = run(seq, total)
    expect(c.count).toBe(2)
  })

  it('stays at zero while the person just stands', () => {
    const rand = seeded(3)
    const { c } = run(() => STANDING + (rand() * 2 - 1) * 4, 10000)
    expect(c.count).toBe(0)
    expect(c.phase).toBe('standing')
  })
})
