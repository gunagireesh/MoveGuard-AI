import { describe, expect, it } from 'vitest'
import spec from '../model/squatFormModel.json'
import { checkSpec, predictFromFeatures, predictSessionForm, type FormModelSpec } from '../formModel'
import { MODEL_FEATURE_NAMES, buildModelFeatures, median, repTrackingShare } from '../modelFeatures'
import type { RepRecord } from '../observations'

function frontRep(i: number, over: Partial<{ inward: number; knee: [number, number]; frames: number; usable: number }> = {}): RepRecord {
  const [kl, kr] = over.knee ?? [110, 112]
  const inward = over.inward ?? 0.02
  return {
    index: i + 1,
    view: 'front',
    durationMs: 1200 + 100 * i,
    descentMs: 600,
    ascentMs: 600 + 100 * i,
    peakDepth: 0.4 + i * 0.01,
    frames: over.frames ?? 20,
    usableFrames: over.usable ?? 20,
    keyVisibilityMean: 0.95,
    front: { minKneeAngle: { left: kl, right: kr }, maxKneeInward: { left: inward, right: inward / 2 }, maxHipTilt: -0.02 },
    side: null,
    observations: [],
  }
}

function sideRep(i: number): RepRecord {
  return {
    index: i + 1,
    view: 'side',
    durationMs: 1300,
    descentMs: 650,
    ascentMs: 650,
    peakDepth: 0.45,
    frames: 20,
    usableFrames: 20,
    keyVisibilityMean: 0.8,
    front: null,
    side: { side: 'right', minKneeAngle: 80 + i, minHipAngle: 70 + i, maxTrunkLean: 38 + i, maxHipBelowKnee: -0.1, depthCategory: 'near-parallel', heelLift: 0.01, toeShift: 0 },
    observations: [],
  }
}

describe('form model features (same as training/features.py)', () => {
  it('bundled model matches the TypeScript feature order', () => {
    expect(() => checkSpec()).not.toThrow()
    expect((spec as { feature_names: string[] }).feature_names).toEqual([...MODEL_FEATURE_NAMES])
  })

  it('rejects a model whose feature order differs', () => {
    const bad = { ...(spec as unknown as FormModelSpec), feature_names: [...MODEL_FEATURE_NAMES].reverse() }
    expect(() => checkSpec(bad)).toThrow()
  })

  it('aggregates front reps like the Python test case', () => {
    const f = buildModelFeatures([0, 1, 2].map((i) => frontRep(i)), 'front')
    expect(f.view_side).toBe(0)
    expect(f.peak_depth_median).toBeCloseTo(0.41)
    expect(f.rep_duration_s_median).toBeCloseTo(1.3)
    expect(f.front_knee_angle_median).toBeCloseTo(111)
    expect(f.front_knee_angle_lr_diff_median).toBeCloseTo(2)
    expect(f.front_knee_inward_max_median).toBeCloseTo(0.02)
    expect(f.front_hip_tilt_abs_median).toBeCloseTo(0.02)
    expect(f.side_knee_angle_median).toBeNull()
  })

  it('median of an even count averages the middle two and skips missing values', () => {
    expect(median([83, null, 80, 81, 82])).toBeCloseTo(81.5)
    expect(median([null, undefined])).toBeNull()
  })

  it('tracking share counts frames over all reps', () => {
    expect(repTrackingShare([frontRep(0, { frames: 10, usable: 10 }), frontRep(1, { frames: 30, usable: 15 })])).toBeCloseTo(25 / 40)
    expect(repTrackingShare([])).toBe(0)
  })
})

describe('form model gating (no fabricated results)', () => {
  it('needs at least 3 reps and gives no probability otherwise', () => {
    const r = predictSessionForm([frontRep(0), frontRep(1)], 'front')
    expect(r.status).toBe('insufficient-data')
    expect(r.label).toBeNull()
    expect(r.pBad).toBeNull()
  })

  it('needs 80% tracking during reps', () => {
    const r = predictSessionForm([0, 1, 2].map((i) => frontRep(i, { frames: 20, usable: 10 })), 'front')
    expect(r.status).toBe('insufficient-data')
  })

  it('refuses unsupported views', () => {
    const f = buildModelFeatures([frontRep(0)], 'front')
    expect(predictFromFeatures(f, 'diagonal' as never, 5, 1).status).toBe('unsupported-view')
  })

  it('missing joint measurements give insufficient data, not a guess', () => {
    const reps = [0, 1, 2].map((i) => frontRep(i))
    for (const r of reps) r.front!.maxKneeInward = { left: null, right: null }
    expect(predictSessionForm(reps, 'front').status).toBe('insufficient-data')
  })

  it('side view is reported as not reliable (decided from cross-validation), without a label', () => {
    const r = predictSessionForm([0, 1, 2, 3].map(sideRep), 'side')
    expect(r.status).toBe('not-reliable-view')
    expect(r.label).toBeNull()
  })

  it('out-of-range input is uncertain', () => {
    expect(predictSessionForm([0, 1, 2].map((i) => frontRep(i, { inward: 5 })), 'front').status).toBe('uncertain')
  })

  it('a verdict is only given outside the uncertain band, with explanations from measured values', () => {
    const d = (spec as unknown as FormModelSpec).decision
    let verdicts = 0
    for (const inward of [0, 0.05, 0.1]) {
      for (const knee of [[90, 92], [120, 125], [140, 150]] as [number, number][]) {
        const r = predictSessionForm([0, 1, 2, 3].map((i) => frontRep(i, { inward, knee })), 'front')
        expect(r.pBad === null || (r.pBad >= 0 && r.pBad <= 1)).toBe(true)
        if (r.status === 'ok') {
          verdicts += 1
          expect(r.pBad! <= d.uncertain_band[0] || r.pBad! >= d.uncertain_band[1]).toBe(true)
          expect(r.label).toBe(r.pBad! >= 0.5 ? 'bad' : 'good')
          expect(r.contributions.length).toBeGreaterThan(0)
          expect(r.contributions[0].text).toMatch(/training average/)
        } else {
          expect(r.label).toBeNull()
        }
      }
    }
    expect(verdicts).toBeGreaterThan(0)
  })
})
