import { describe, expect, it } from 'vitest'
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { DistressDetector, torsoReading } from '../distressDetector'

/** Synthetic test poses (unit-test fixtures only, never used by the app). */
const W = 640
const H = 480
function pose(sh: [number, number], hip: [number, number], vis = 1): NormalizedLandmark[] {
  const lm: NormalizedLandmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: vis }))
  lm[11] = { x: sh[0] - 0.04, y: sh[1], z: 0, visibility: vis }
  lm[12] = { x: sh[0] + 0.04, y: sh[1], z: 0, visibility: vis }
  lm[23] = { x: hip[0] - 0.03, y: hip[1], z: 0, visibility: vis }
  lm[24] = { x: hip[0] + 0.03, y: hip[1], z: 0, visibility: vis }
  return lm
}
const UPRIGHT = pose([0.5, 0.3], [0.5, 0.55])
const LYING = pose([0.25, 0.82], [0.55, 0.86])

function run(d: DistressDetector, frames: { lm: NormalizedLandmark[] | undefined; ms: number }[], t0 = 0, dt = 33) {
  let t = t0
  const events = []
  for (const f of frames) {
    for (let e = 0; e < f.ms; e += dt) {
      const ev = d.push(f.lm, t, W, H)
      if (ev) events.push(ev)
      t += dt
    }
  }
  return { events, t }
}

/** Interpolated pose between upright and a forward lean (side-view squat). */
function leaning(deg: number): NormalizedLandmark[] {
  const len = 0.25
  const rad = (deg * Math.PI) / 180
  // vertical distances are scaled by W/H so the pixel angle equals deg
  return pose([0.5 + Math.sin(rad) * len, 0.6 - Math.cos(rad) * len * (W / H)], [0.5, 0.6])
}

describe('torso angle', () => {
  it('is ~0° upright and ~80-90° lying', () => {
    expect(torsoReading(UPRIGHT, W, H)!.angleDeg).toBeLessThan(5)
    expect(torsoReading(LYING, W, H)!.angleDeg).toBeGreaterThan(75)
    expect(torsoReading(pose([0.5, 0.3], [0.5, 0.55], 0.3), W, H)).toBeNull()
  })
})

describe('possible fall-like event heuristic (experimental)', () => {
  it('triggers after a sudden change to lying and 3 s of stillness', () => {
    const d = new DistressDetector()
    const { events } = run(d, [{ lm: UPRIGHT, ms: 2000 }, { lm: leaning(45), ms: 200 }, { lm: LYING, ms: 3600 }])
    expect(events).toHaveLength(1)
    expect(events[0].type).toBe('possible-fall-inactivity')
  })

  it('does not trigger during normal squats with forward lean (side view)', () => {
    const d = new DistressDetector()
    const frames = []
    for (let rep = 0; rep < 10; rep++) frames.push({ lm: UPRIGHT, ms: 800 }, { lm: leaning(25), ms: 400 }, { lm: leaning(50), ms: 900 }, { lm: leaning(25), ms: 400 })
    expect(run(d, frames).events).toHaveLength(0)
  })

  it('does not treat lost tracking as a fall', () => {
    const d = new DistressDetector()
    expect(run(d, [{ lm: UPRIGHT, ms: 2000 }, { lm: undefined, ms: 10000 }]).events).toHaveLength(0)
    expect(run(d, [{ lm: UPRIGHT, ms: 2000 }, { lm: pose([0.25, 0.82], [0.55, 0.86], 0.2), ms: 8000 }]).events).toHaveLength(0)
  })

  it('drops the candidate if tracking disappears for more than 2 s', () => {
    const d = new DistressDetector()
    expect(run(d, [{ lm: UPRIGHT, ms: 1000 }, { lm: LYING, ms: 500 }, { lm: undefined, ms: 2500 }, { lm: LYING, ms: 3500 }]).events).toHaveLength(0)
  })

  it('does not trigger when the person gets back up', () => {
    const d = new DistressDetector()
    expect(run(d, [{ lm: UPRIGHT, ms: 1000 }, { lm: LYING, ms: 1500 }, { lm: UPRIGHT, ms: 3000 }]).events).toHaveLength(0)
  })

  it('does not trigger when lying down slowly (not sudden)', () => {
    const d = new DistressDetector()
    expect(run(d, [{ lm: UPRIGHT, ms: 1000 }, { lm: leaning(45), ms: 3000 }, { lm: LYING, ms: 5000 }]).events).toHaveLength(0)
  })

  it('does not trigger while the person keeps moving on the floor', () => {
    const d = new DistressDetector()
    const frames = [{ lm: UPRIGHT, ms: 1000 }]
    for (let i = 0; i < 12; i++) frames.push({ lm: pose([0.25 + (i % 2) * 0.2, 0.82], [0.55 + (i % 2) * 0.2, 0.86]), ms: 500 })
    expect(run(d, frames).events).toHaveLength(0)
  })

  it('alerts only once until the person is upright again', () => {
    const d = new DistressDetector()
    const first = run(d, [{ lm: UPRIGHT, ms: 1000 }, { lm: LYING, ms: 10000 }])
    expect(first.events).toHaveLength(1)
    const second = run(d, [{ lm: UPRIGHT, ms: 1000 }, { lm: LYING, ms: 5000 }], first.t + 40000)
    expect(second.events).toHaveLength(1)
  })
})
