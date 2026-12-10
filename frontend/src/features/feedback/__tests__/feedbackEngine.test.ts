import { describe, expect, it } from 'vitest'
import { SquatAnalyzer, type SessionSummary } from '../../squat/analyzer'
import { EXERCISE_LIBRARY, EXERCISES_FOR_OBSERVATION } from '../../squat/exerciseLibrary'
import { FRAME_MS, H, W, makePose, seeded, squatSchedule, type PoseParams } from '../../squat/__tests__/poseFixtures'
import { buildFeedback, RELIABILITY, type FeedbackReport } from '../feedbackEngine'

/** Runs a synthetic session (test fixtures only) through the real Phase 3 analyser, then the feedback engine. */
function run(view: 'front' | 'side', reps: number, extra: Partial<PoseParams> = {}, depth = 1, dropout?: (t: number) => boolean) {
  const a = new SquatAnalyzer(view, 0)
  const rand = seeded(7)
  const { q, total } = squatSchedule(reps, depth)
  for (let t = 0; t <= total; t += FRAME_MS) {
    a.push(dropout?.(t) ? undefined : makePose({ view, q: q(t), jitter: 1.5, rand, ...extra }), t, W, H)
  }
  const summary = a.finish(total)
  return { summary, fb: buildFeedback(summary) }
}

/** Body check just passes (required points at 0.52), but the mean key-landmark visibility is about 0.43. */
const LOW_BUT_PASSING: Record<number, number> = { 0: 0.2, 7: 0.52, 31: 0.1, 32: 0.1, ...Object.fromEntries([11, 12, 23, 24, 25, 26, 27, 28, 29, 30].map((i) => [i, 0.52])) }

const cat = (fb: FeedbackReport, c: string) => fb.categories.find((x) => x.category === c)!
const ids = (fb: FeedbackReport) => fb.findings.map((f) => f.observationId)

/** Every finding must carry its measurement, explanation and reference, and every exercise a reason. */
function expectExplainable(fb: FeedbackReport) {
  for (const f of fb.findings) {
    expect(f.measurement.label.length).toBeGreaterThan(0)
    expect(f.measurement.value).toMatch(/\d/)
    expect(f.measurement.reference.length).toBeGreaterThan(0)
    expect(f.explanation.length).toBeGreaterThan(20)
    if (f.status === 'occasional') expect(f.exerciseIds).toHaveLength(0)
  }
  for (const e of fb.exercises) {
    expect(EXERCISE_LIBRARY).toContain(e.exercise)
    expect(e.reasons.length).toBeGreaterThan(0)
    expect(e.exercise.safety.length).toBeGreaterThan(0)
    expect(e.exercise.review.status).toBe('not-reviewed')
  }
  const text = JSON.stringify(fb).toLowerCase()
  for (const word of ['diagnos', 'injury risk', 'prevents injur', 'valgus', 'patholog']) expect(text).not.toContain(word)
}

describe('Good movement', () => {
  it('front view: no findings, measured knee values shown, no exercises', () => {
    const { fb } = run('front', 5)
    expect(fb.canGiveFeedback).toBe(true)
    expect(fb.reliability.level).toBe('good')
    expect(fb.findings).toHaveLength(0)
    expect(fb.exercises).toHaveLength(0)
    expect(cat(fb, 'knee-alignment').state).toBe('within-reference')
    expect(cat(fb, 'knee-alignment').measurements.map((m) => m.label)).toContain('Inward knee movement, left')
    expect(cat(fb, 'left-right').state).toBe('within-reference')
    expect(cat(fb, 'tracking').state).toBe('tracking-ok')
    expect(fb.headline).toContain('No consistent movement pattern')
    expectExplainable(fb)
  })

  it('side view: full-depth squats with moderate lean give no findings', () => {
    const { fb } = run('side', 5)
    expect(fb.findings).toHaveLength(0)
    expect(cat(fb, 'depth').state).toBe('within-reference')
    expect(cat(fb, 'trunk-lean').state).toBe('within-reference')
    expect(cat(fb, 'heel').state).toBe('within-reference')
  })
})

describe('Knee alignment deviation', () => {
  it('names the knee, shows the measurement and threshold, and explains each exercise', () => {
    const { fb } = run('front', 5, { valgusLeft: 30 })
    const f = fb.findings.find((x) => x.observationId === 'knee-inward-left')!
    expect(f.status).toBe('observed')
    expect(f.repsSeen).toBe(5)
    expect(f.measurement.value).toMatch(/hip widths inward/)
    expect(f.measurement.reference).toContain('0.15')
    expect(f.uncertainty.join(' ')).toContain('2D')
    expect(ids(fb)).not.toContain('knee-inward-right')
    expect(cat(fb, 'knee-alignment').state).toBe('deviation')
    expect(fb.exercises.map((e) => e.exercise.id)).toContain('clamshell')
    expect(fb.exercises[0].reasons[0]).toContain('Left knee moved inward in 5 of 5 reps')
    expectExplainable(fb)
  })
})

describe('Insufficient depth', () => {
  it('side view half squats are reported as above parallel with the knee angle', () => {
    const { fb } = run('side', 4, {}, 0.55)
    const f = fb.findings.find((x) => x.observationId === 'depth-above-parallel')!
    expect(f.status).toBe('observed')
    expect(f.measurement.value).toMatch(/°$/)
    expect(f.measurement.raw).toBeGreaterThan(100)
    expect(f.explanation).toContain('not wrong in itself')
    expect(fb.exercises.map((e) => e.exercise.id)).toContain('box-squat')
    expectExplainable(fb)
  })
})

describe('Trunk lean', () => {
  it('reports forward lean beyond 45° with the measured angle', () => {
    const { fb } = run('side', 4, { trunkScale: 1.5 })
    const f = fb.findings.find((x) => x.observationId === 'trunk-lean')!
    expect(f.status).toBe('observed')
    expect(f.measurement.raw).toBeGreaterThan(45)
    expect(f.uncertainty.join(' ')).toContain('camera is level')
    expect(fb.exercises.map((e) => e.exercise.id)).toContain('wall-squat')
    expectExplainable(fb)
  })
})

describe('Missing landmarks', () => {
  it('knees hidden: no reps, no movement feedback, tracking advice only', () => {
    const { fb } = run('front', 3, { visibilityOverride: { 25: 0.2, 26: 0.2 } })
    expect(fb.canGiveFeedback).toBe(false)
    expect(fb.findings).toHaveLength(0)
    expect(fb.exercises).toHaveLength(0)
    expect(fb.reliability.level).toBe('insufficient')
    expect(cat(fb, 'knee-alignment').state).toBe('insufficient-data')
    expect(cat(fb, 'tracking').state).toBe('tracking-issues')
    expect(fb.trackingTips.length).toBeGreaterThan(0)
    expect(fb.headline).toContain('No complete squats')
  })

  it('heel points unclear: heel feedback is not given even with a heel rise', () => {
    const { fb } = run('side', 3, { heelRise: 25, visibilityOverride: { 29: 0.6, 31: 0.6 } })
    expect(cat(fb, 'heel').state).toBe('not-measurable')
    expect(ids(fb)).not.toContain('heel-lift')
  })

  it('heel points clear: a heel rise is reported as possible', () => {
    const { fb } = run('side', 3, { heelRise: 25 })
    const f = fb.findings.find((x) => x.observationId === 'heel-lift')!
    expect(f.status).toBe('observed')
    expect(f.uncertainty.join(' ')).toContain('possible')
    expect(fb.exercises.map((e) => e.exercise.id)).toContain('calf-stretch')
  })
})

describe('Uncertain measurements', () => {
  it('reps with low landmark visibility are excluded, so no feedback is generated from them', () => {
    const { summary, fb } = run('front', 4, { valgusLeft: 30, visibility: 0.45, visibilityOverride: LOW_BUT_PASSING })
    expect(summary.reps).toBeGreaterThan(0) // the analyser still counted reps…
    expect(summary.deviations.length).toBeGreaterThan(0) // …and its rules fired…
    expect(fb.reliability.reliableReps).toBe(0) // …but none of the reps is reliable enough
    expect(fb.canGiveFeedback).toBe(false)
    expect(fb.findings).toHaveLength(0)
    expect(fb.exercises).toHaveLength(0)
    expect(fb.reliability.excludedReps[0].reason).toContain('not clearly visible')
  })

  it('a pattern seen in only one rep is "occasional", carries an uncertainty note and gets no exercises', () => {
    const { summary } = run('front', 4)
    const s: SessionSummary = structuredClone(summary)
    s.repRecords[1].observations.push({ id: 'hip-uneven', text: 'Hips were uneven', detail: '' })
    s.repRecords[1].front!.maxHipTilt = 0.07
    const fb = buildFeedback(s)
    const f = fb.findings.find((x) => x.observationId === 'hip-uneven')!
    expect(f.status).toBe('occasional')
    expect(f.uncertainty[0]).toContain('only 1 of 4')
    expect(f.exerciseIds).toHaveLength(0)
    expect(fb.exercises).toHaveLength(0)
    expect(cat(fb, 'left-right').state).toBe('occasional')
  })

  it('a value close to the reference is flagged as borderline', () => {
    const { summary } = run('front', 3)
    const s: SessionSummary = structuredClone(summary)
    for (const r of s.repRecords) {
      r.front!.maxKneeInward.left = 0.155
      r.observations.push({ id: 'knee-inward-left', text: '', detail: '' })
    }
    const f = buildFeedback(s).findings[0]
    expect(f.observationId).toBe('knee-inward-left')
    expect(f.uncertainty.join(' ')).toContain('close to the reference')
  })

  it('a rep with mostly lost tracking is left out and lowers the reliability level', () => {
    const { summary } = run('front', 4, { valgusLeft: 30 })
    const s: SessionSummary = structuredClone(summary)
    s.repRecords[0].usableFrames = Math.floor(s.repRecords[0].frames * 0.5)
    const fb = buildFeedback(s)
    expect(fb.reliability.reliableReps).toBe(3)
    expect(fb.reliability.level).toBe('reduced')
    expect(fb.findings[0].repsChecked).toBe(3)
    expect(fb.findings[0].uncertainty.join(' ')).toContain('Based on 3 of 4 reps')
  })

  it('only one reliable rep: no movement feedback', () => {
    const { fb } = run('front', 1, { valgusLeft: 30 })
    expect(fb.reliability.totalReps).toBe(1)
    expect(fb.canGiveFeedback).toBe(false)
    expect(fb.findings).toHaveLength(0)
    expect(fb.reliability.notes.join(' ')).toContain(`At least ${RELIABILITY.minReliableReps}`)
  })
})

describe('Unsupported camera view', () => {
  it('front view does not assess depth, trunk lean or heels, and says why', () => {
    const { fb } = run('front', 3, {}, 0.55)
    for (const c of ['depth', 'trunk-lean', 'heel']) expect(cat(fb, c).state).toBe('not-in-this-view')
    expect(cat(fb, 'depth').summary).toContain('Side view')
    expect(ids(fb)).not.toContain('depth-above-parallel')
  })

  it('side view does not assess knee alignment or left-right differences', () => {
    const { fb } = run('side', 3)
    expect(cat(fb, 'knee-alignment').state).toBe('not-in-this-view')
    expect(cat(fb, 'left-right').state).toBe('not-in-this-view')
  })

  it('person facing the camera in Side view: nothing is measured and no feedback is given', () => {
    const a = new SquatAnalyzer('side', 0)
    const { q, total } = squatSchedule(3)
    for (let t = 0; t <= total; t += FRAME_MS) a.push(makePose({ view: 'front', q: q(t), valgusLeft: 30 }), t, W, H)
    const fb = buildFeedback(a.finish(total))
    expect(fb.canGiveFeedback).toBe(false)
    expect(fb.findings).toHaveLength(0)
    expect(fb.exercises).toHaveLength(0)
  })
})

describe('Multiple observations in one session', () => {
  it('side view: partial depth and trunk lean together, exercises merged and capped', () => {
    const { fb } = run('side', 4, { trunkScale: 2.2, heelRise: 25 }, 0.6)
    expect(ids(fb)).toEqual(expect.arrayContaining(['depth-above-parallel', 'trunk-lean']))
    expect(fb.findings.filter((f) => f.status === 'observed').length).toBeGreaterThanOrEqual(2)
    expect(fb.exercises.length).toBeLessThanOrEqual(4)
    expect(new Set(fb.exercises.map((e) => e.exercise.id)).size).toBe(fb.exercises.length)
    expect(fb.headline).toMatch(/movement patterns stood out/)
    expectExplainable(fb)
  })

  it('front view: both knees inward plus uneven hips', () => {
    const { summary } = run('front', 4, { valgusLeft: 30, valgusRight: 30 })
    const s: SessionSummary = structuredClone(summary)
    for (const r of s.repRecords) {
      r.front!.maxHipTilt = 0.08
      r.observations.push({ id: 'hip-uneven', text: '', detail: '' })
    }
    const fb = buildFeedback(s)
    expect(ids(fb)).toEqual(expect.arrayContaining(['knee-inward-left', 'knee-inward-right', 'hip-uneven']))
    expect(cat(fb, 'knee-alignment').state).toBe('deviation')
    expect(cat(fb, 'left-right').state).toBe('deviation')
    expectExplainable(fb)
  })
})

describe('Exercise library', () => {
  it('every exercise has the required fields, is marked unreviewed and makes no injury claims', () => {
    for (const e of EXERCISE_LIBRARY) {
      expect(e.name && e.targetMovement && e.purpose).toBeTruthy()
      expect(e.instructions.length).toBeGreaterThanOrEqual(2)
      expect(e.categories.length).toBeGreaterThan(0)
      expect(e.safety.length).toBeGreaterThan(0)
      expect(e.review.status).toBe('not-reviewed')
      expect(e.review.reviewer).toBeNull()
      expect(JSON.stringify(e).toLowerCase()).not.toMatch(/prevents? injur|cures?|treats?|rehabilitat/)
    }
  })

  it('the curated mapping only uses existing, relevant exercises', () => {
    for (const [obs, list] of Object.entries(EXERCISES_FOR_OBSERVATION)) {
      for (const id of list) expect(EXERCISE_LIBRARY.find((e) => e.id === id)?.relevantTo).toContain(obs)
    }
  })
})
