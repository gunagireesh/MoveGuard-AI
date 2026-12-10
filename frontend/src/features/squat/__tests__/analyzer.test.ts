import { describe, expect, it } from 'vitest'
import { SquatAnalyzer } from '../analyzer'
import { checkBody } from '../../pose/landmarks'
import { measureFrame } from '../measure'
import { suggestExercises } from '../exerciseLibrary'
import { FRAME_MS, H, MAX, W, makePose, seeded, squatSchedule, type PoseParams } from './poseFixtures'

function session(view: 'front' | 'side', reps: number, extra: Partial<PoseParams> = {}, depth = 1, dropout?: (t: number) => boolean) {
  const a = new SquatAnalyzer(view, 0)
  const rand = seeded(11)
  const { q, total } = squatSchedule(reps, depth)
  for (let t = 0; t <= total; t += FRAME_MS) {
    const lm = dropout?.(t) ? undefined : makePose({ view, q: q(t), jitter: 1.5, rand, ...extra })
    a.push(lm, t, W, H)
  }
  return { a, summary: a.finish(total) }
}

describe('Front view', () => {
  it('counts 5 reps, reports both front-plane knee angles and no side-only metrics', () => {
    const { summary } = session('front', 5)
    expect(summary.reps).toBe(5)
    expect(summary.view).toBe('front')
    expect(summary.kneeAngleKind).toBe('front-plane')
    expect(summary.avgKneeAngle.left).not.toBeNull()
    expect(summary.avgKneeAngle.right).not.toBeNull()
    expect(summary.avgHipAngle).toBeNull()
    expect(summary.avgMaxTrunkLean).toBeNull()
    expect(summary.trackedShare).toBeGreaterThan(0.99)
    expect(summary.deviations).toHaveLength(0)
    expect(summary.limitations.join(' ')).toContain('front-plane')
  })

  it('observes inward movement of the left knee only, and the left/right difference', () => {
    const { summary } = session('front', 5, { valgusLeft: 30 })
    const ids = summary.deviations.map((d) => d.id)
    expect(ids).toContain('knee-inward-left')
    expect(ids).not.toContain('knee-inward-right')
    expect(ids).toContain('knee-inward-uneven')
    expect(summary.deviations.find((d) => d.id === 'knee-inward-left')?.reps).toBe(5)
    expect(summary.suggestions.map((e) => e.id)).toContain('clamshell')
  })

  it('observes both knees moving inward without an asymmetry note', () => {
    const { summary } = session('front', 3, { valgusLeft: 30, valgusRight: 30 })
    const ids = summary.deviations.map((d) => d.id)
    expect(ids).toContain('knee-inward-left')
    expect(ids).toContain('knee-inward-right')
    expect(ids).not.toContain('knee-inward-uneven')
  })
})

describe('Side view', () => {
  it('counts 5 reps and measures knee, hip and trunk angles close to the true geometry', () => {
    const { summary } = session('side', 5)
    expect(summary.reps).toBe(5)
    expect(summary.nearSide).toBe('left')
    // True values at full depth: knee = 180 − (thigh + shank), hip = 180 − (thigh + trunk), trunk = trunk.
    expect(summary.avgKneeAngle.left!).toBeCloseTo(180 - MAX.thigh - MAX.shank, -0.5) // within ±2.5°
    expect(summary.avgKneeAngle.right).toBeNull() // far side is never reported
    expect(summary.avgHipAngle!).toBeCloseTo(180 - MAX.thigh - MAX.trunk, -0.5)
    expect(summary.avgMaxTrunkLean!).toBeCloseTo(MAX.trunk, -0.5)
    expect(summary.depthBreakdown?.['parallel-or-below']).toBe(5)
    expect(summary.limitations.join(' ')).toContain('nearest the camera')
  })

  it('observes partial depth and trunk lean on half squats with more lean', () => {
    const { summary } = session('side', 3, {}, 0.55)
    const ids = summary.deviations.map((d) => d.id)
    expect(summary.reps).toBe(3)
    expect(ids).toContain('depth-above-parallel')
    expect(ids).not.toContain('trunk-lean') // 22° is below the 45° note threshold
  })

  it('observes a heel lift when heels are clearly visible', () => {
    const { summary } = session('side', 3, { heelRise: 25 })
    expect(summary.heelMeasuredReps).toBe(3)
    expect(summary.deviations.map((d) => d.id)).toContain('heel-lift')
  })

  it('does not measure heels when heel/toe points have low visibility', () => {
    const { summary } = session('side', 3, { heelRise: 25, visibilityOverride: { 29: 0.6, 31: 0.6 } })
    expect(summary.reps).toBe(3)
    expect(summary.heelMeasuredReps).toBe(0)
    expect(summary.deviations.map((d) => d.id)).not.toContain('heel-lift')
    expect(summary.limitations.join(' ')).toContain('Heel movement was not measured')
  })
})

describe('Missing landmarks and wrong view', () => {
  it('names the missing joints and reports nothing when the feet are out of frame', () => {
    const lm = makePose({ view: 'front', q: 0, offset: { 27: { x: 0, y: 80 }, 28: { x: 0, y: 80 }, 29: { x: 0, y: 80 }, 30: { x: 0, y: 80 } } })
    const body = checkBody(lm, 'front')
    expect(body.status).toBe('partial')
    expect(body.missing).toEqual(expect.arrayContaining(['Left ankle', 'Right ankle', 'Left heel', 'Right heel']))
    expect(body.issues.join(' ')).toContain('left ankle')
    expect(body.tooClose).toBe(true)
    const m = measureFrame(lm, 'front', W, H, 0)
    expect(m.valid).toBe(false)
    expect(m.front).toBeNull()
  })

  it('counts nothing and gives no angles while knees are hidden', () => {
    const { a, summary } = session('front', 3, { visibilityOverride: { 25: 0.2, 26: 0.2 } })
    expect(summary.reps).toBe(0)
    expect(summary.trackedShare).toBe(0)
    expect(summary.avgKneeAngle.left).toBeNull()
    expect(a.snapshot().kneeAngle.left).toBeNull()
    expect(summary.suggestions).toHaveLength(0)
  })

  it('does not count a squat during which the person left the frame', () => {
    const { summary } = session('front', 3, {}, 1, (t) => t > 3100 + 1400 && t < 3100 + 2400)
    expect(summary.reps).toBe(2)
    expect(summary.cancelledReps).toBe(1)
    expect(summary.limitations.join(' ')).toContain('not counted')
  })

  it('pauses analysis when the person faces the camera in Side view', () => {
    const a = new SquatAnalyzer('side', 0)
    const { q, total } = squatSchedule(3)
    for (let t = 0; t <= total; t += FRAME_MS) a.push(makePose({ view: 'front', q: q(t) }), t, W, H)
    const snap = a.snapshot()
    expect(snap.quality).toBe('wrong-view')
    expect(snap.qualityIssues[0]).toContain('facing the camera')
    expect(a.finish().reps).toBe(0)
  })

  it('pauses analysis when the person is side-on in Front view', () => {
    const a = new SquatAnalyzer('front', 0)
    const { q, total } = squatSchedule(2)
    for (let t = 0; t <= total; t += FRAME_MS) a.push(makePose({ view: 'side', q: q(t) }), t, W, H)
    expect(a.snapshot().quality).not.toBe('good')
    expect(a.finish().reps).toBe(0)
  })

  it('gives no averages and no suggestions for a session with no reps', () => {
    const a = new SquatAnalyzer('front', 0)
    for (let t = 0; t <= 3000; t += FRAME_MS) a.push(undefined, t, W, H)
    const s = a.finish()
    expect(s.reps).toBe(0)
    expect(s.avgPeakDepth).toBeNull()
    expect(s.suggestions).toHaveLength(0)
  })
})

describe('Exercise library', () => {
  it('falls back to a general exercise when nothing was observed', () => {
    expect(suggestExercises({}).map((e) => e.id)).toEqual(['tempo-squat'])
  })
})
