import type { CameraView } from '../pose/landmarks'
import type { SessionSummary } from '../squat/analyzer'
import { EXERCISES_FOR_OBSERVATION, getExercise, type Exercise, type FeedbackCategory } from '../squat/exerciseLibrary'
import { OBSERVATION_THRESHOLDS as T, type ObservationId, type RepRecord } from '../squat/observations'

/**
 * Phase 6A explainable feedback engine.
 *
 * Input: the Phase 3 session summary (real per-rep measurements from MediaPipe landmarks).
 * Output: a FeedbackReport in which every finding names the measurement that triggered it,
 * its value, the reference value it was compared with, a plain-language explanation,
 * uncertainty notes, and exercises from the curated library with the reason for each.
 *
 * Rules:
 * - Only reps with reliable tracking are used. With fewer than RELIABILITY.minReliableReps
 *   reliable reps, no movement feedback is given at all (only tracking advice).
 * - A pattern counts as "observed" only when it shows up consistently; one-off detections are
 *   reported as "occasional" with no exercise suggestions.
 * - Each category is only assessed from the camera view that can measure it.
 * - No ML output is used here. The experimental Phase 5 model is shown separately in the UI.
 * - Movement descriptions only: no diagnosis, no injury-risk statements.
 * Documented in docs/FEEDBACK_ENGINE.md.
 */

export const FEEDBACK_ENGINE_VERSION = '1.0.0'

export const RELIABILITY = {
  /** Session share of frames with complete tracking below which every finding gets an uncertainty note. */
  minSessionTrackedShare: 0.8,
  /** A rep is reliable when at least this share of its frames had complete, usable tracking… */
  minRepUsableShare: 0.8,
  /** …and the mean MediaPipe visibility of the key landmarks was at least this. */
  minRepVisibility: 0.5,
  /** Fewer reliable reps than this: no movement feedback. */
  minReliableReps: 2,
  /** A pattern is "observed" when seen in at least this share of reliable reps (and in at least minConsistentReps). */
  consistentShare: 0.5,
  minConsistentReps: 2,
  /** A median within this fraction of its reference value is flagged as borderline. */
  borderlineMargin: 0.1,
  /** Side view: heel feedback needs heel/toe points measured in at least this share of reliable reps. */
  minHeelMeasuredShare: 0.5,
} as const

export type CategoryState =
  | 'deviation' // consistently past the reference value
  | 'occasional' // past the reference in some reps only
  | 'within-reference' // measured, nothing past the reference
  | 'not-in-this-view' // this camera view cannot measure it
  | 'not-measurable' // the view supports it but the landmarks were not clear enough
  | 'insufficient-data' // too few reliable reps
  | 'tracking-ok'
  | 'tracking-issues'

export interface MeasurementLine {
  label: string
  value: string
}

export interface Finding {
  observationId: ObservationId
  category: FeedbackCategory
  status: 'observed' | 'occasional'
  title: string
  /** Plain-language explanation of what was seen. */
  explanation: string
  /** The measurement that triggered it. */
  measurement: {
    label: string
    /** Median over the reps in which it was seen. */
    value: string
    raw: number
    /** Lowest–highest over those reps (when more than one). */
    range: string | null
    reference: string
  }
  repsSeen: number
  repsChecked: number
  uncertainty: string[]
  exerciseIds: string[]
}

export interface CategoryResult {
  category: FeedbackCategory
  title: string
  state: CategoryState
  summary: string
  measurements: MeasurementLine[]
}

export interface SuggestedExercise {
  exercise: Exercise
  reasons: string[]
  forObservations: ObservationId[]
}

export type ReliabilityLevel = 'good' | 'reduced' | 'insufficient'

export interface FeedbackReport {
  engineVersion: string
  view: CameraView
  canGiveFeedback: boolean
  headline: string
  reliability: {
    level: ReliabilityLevel
    trackedShare: number
    totalReps: number
    reliableReps: number
    excludedReps: { index: number; reason: string }[]
    meanVisibility: number | null
    notes: string[]
  }
  findings: Finding[]
  categories: CategoryResult[]
  exercises: SuggestedExercise[]
  trackingTips: string[]
}

export const CATEGORY_INFO: Record<FeedbackCategory, { title: string; views: CameraView[]; notInViewReason: Partial<Record<CameraView, string>> }> = {
  'knee-alignment': {
    title: 'Knee alignment',
    views: ['front'],
    notInViewReason: { side: 'Needs the Front view: from the side, inward knee movement is hidden.' },
  },
  depth: {
    title: 'Squat depth',
    views: ['side'],
    notInViewReason: { front: 'Needs the Side view: from the front, the thighs point at the camera, so true depth and knee bend cannot be measured.' },
  },
  'trunk-lean': {
    title: 'Trunk lean',
    views: ['side'],
    notInViewReason: { front: 'Needs the Side view: forward lean is toward the camera in the Front view.' },
  },
  'left-right': {
    title: 'Left-right differences',
    views: ['front'],
    notInViewReason: { side: 'Needs the Front view: from the side, only the near leg is measured.' },
  },
  heel: {
    title: 'Heel movement',
    views: ['side'],
    notInViewReason: { front: 'Needs the Side view with heels and toes clearly visible.' },
  },
  tracking: { title: 'Tracking quality', views: ['front', 'side'], notInViewReason: {} },
}

const CATEGORY_ORDER: FeedbackCategory[] = ['knee-alignment', 'depth', 'trunk-lean', 'left-right', 'heel', 'tracking']

export const TRACKING_TIPS = [
  'Keep your whole body, from head to feet, inside the frame for the whole set.',
  'Place the camera about hip height and 2–3 m away, and keep it still.',
  'Use even lighting from the front; avoid a bright window behind you.',
  'Wear clothing that contrasts with the background, and keep the area around you clear.',
]

interface ObservationDef {
  category: FeedbackCategory
  title: string
  explanation: string
  measurementLabel: string
  /** Value of the triggering measurement for one rep, or null when not measured. */
  value: (r: RepRecord) => number | null
  threshold: number
  format: (v: number) => string
  reference: string
  /** Extra uncertainty that always applies to this measurement. */
  caveat?: string
}

const f2 = (v: number) => v.toFixed(2)
const deg = (v: number) => `${Math.round(v)}°`
/** Negative inward movement means the knee moved outward compared with standing. */
const inward = (v: number) => (v < 0 ? `${f2(-v)} hip widths outward` : `${f2(v)} hip widths inward`)
const absDiff = (a: number | null | undefined, b: number | null | undefined) => (a == null || b == null ? null : Math.abs(a - b))

export const OBSERVATION_DEFS: Record<ObservationId, ObservationDef> = {
  'knee-inward-left': {
    category: 'knee-alignment',
    title: 'Left knee moved inward',
    explanation:
      'As you lowered, your left knee moved toward the middle, inside the line of your left ankle, more than it was when you stood. The app measures how far the knee moved inward compared with the ankle, in hip widths.',
    measurementLabel: 'Largest inward knee movement, left (compared with standing)',
    value: (r) => r.front?.maxKneeInward.left ?? null,
    threshold: T.kneeInward,
    format: inward,
    reference: `noted at ${f2(T.kneeInward)} hip widths inward or more`,
    caveat: 'This is a 2D estimate of knee position from one camera, not a clinical measurement.',
  },
  'knee-inward-right': {
    category: 'knee-alignment',
    title: 'Right knee moved inward',
    explanation:
      'As you lowered, your right knee moved toward the middle, inside the line of your right ankle, more than it was when you stood. The app measures how far the knee moved inward compared with the ankle, in hip widths.',
    measurementLabel: 'Largest inward knee movement, right (compared with standing)',
    value: (r) => r.front?.maxKneeInward.right ?? null,
    threshold: T.kneeInward,
    format: inward,
    reference: `noted at ${f2(T.kneeInward)} hip widths inward or more`,
    caveat: 'This is a 2D estimate of knee position from one camera, not a clinical measurement.',
  },
  'knee-inward-uneven': {
    category: 'left-right',
    title: 'Knees moved inward by different amounts',
    explanation: 'One knee travelled inward noticeably more than the other during the squat, so the two sides did not move the same way.',
    measurementLabel: 'Difference in inward knee movement, left vs right',
    value: (r) => absDiff(r.front?.maxKneeInward.left, r.front?.maxKneeInward.right),
    threshold: T.kneeInwardDifference,
    format: (v) => `${f2(v)} hip widths`,
    reference: `noted at a difference of ${f2(T.kneeInwardDifference)} hip widths or more`,
  },
  'knee-angle-uneven': {
    category: 'left-right',
    title: 'Left and right knee angles differed at the bottom',
    explanation: 'At the lowest point, the angle at your left knee and the angle at your right knee were noticeably different, as seen from the front.',
    measurementLabel: 'Difference in knee angle at the bottom (2D front plane)',
    value: (r) => absDiff(r.front?.minKneeAngle.left, r.front?.minKneeAngle.right),
    threshold: T.kneeAngleDifference,
    format: deg,
    reference: `noted at a difference of ${T.kneeAngleDifference}° or more`,
    caveat: 'Front-view knee angles are 2D angles in the camera image, not true knee bend.',
  },
  'hip-uneven': {
    category: 'left-right',
    title: 'One hip dropped lower than the other',
    explanation: 'Compared with when you stood, one hip moved lower than the other during the squat, so your hips were not level.',
    measurementLabel: 'Largest change in hip level, left vs right',
    value: (r) => (r.front?.maxHipTilt == null ? null : Math.abs(r.front.maxHipTilt)),
    threshold: T.hipTilt,
    format: (v) => `${f2(v)} of leg length`,
    reference: `noted at ${f2(T.hipTilt)} of leg length or more`,
  },
  'depth-above-parallel': {
    category: 'depth',
    title: 'Squats stayed above parallel',
    explanation:
      'At the bottom of the squat your hips stayed above knee height and your knee did not bend past the app’s near-parallel reference. A partial squat is not wrong in itself; this only describes how deep the squats were.',
    measurementLabel: 'Smallest knee angle (side view)',
    value: (r) => r.side?.minKneeAngle ?? null,
    threshold: T.nearParallelKnee,
    format: deg,
    reference: `above parallel when the knee angle stays above ${T.nearParallelKnee}° and the hips stay above the knees`,
  },
  'trunk-lean': {
    category: 'trunk-lean',
    title: 'Upper body leaned forward a lot',
    explanation:
      'At some point in the squat your upper body leaned forward more than the app’s reference angle. Some forward lean is a normal part of squatting; this only notes that it was larger than the reference.',
    measurementLabel: 'Largest trunk lean from vertical',
    value: (r) => r.side?.maxTrunkLean ?? null,
    threshold: T.trunkLean,
    format: deg,
    reference: `noted above ${T.trunkLean}° from vertical`,
    caveat: 'Trunk lean assumes the camera is level, not tilted.',
  },
  'heel-lift': {
    category: 'heel',
    title: 'Heel may have lifted',
    explanation: 'Your heel point appeared to rise during the squat while your toes stayed on the floor.',
    measurementLabel: 'Largest heel rise (compared with standing)',
    value: (r) => r.side?.heelLift ?? null,
    threshold: T.heelLift,
    format: (v) => `${f2(v)} of leg length`,
    reference: `noted at ${f2(T.heelLift)} of leg length or more while the toes stay still`,
    caveat: 'Heel and toe points are small and often hard to track, so treat this as possible rather than certain.',
  },
}

function median(xs: number[]): number | null {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function repReliability(r: RepRecord): string | null {
  const share = r.frames > 0 ? r.usableFrames / r.frames : 0
  if (share < RELIABILITY.minRepUsableShare) return `tracking complete in only ${Math.round(share * 100)}% of its frames`
  if (r.keyVisibilityMean === null || r.keyVisibilityMean < RELIABILITY.minRepVisibility) return 'key body points were not clearly visible'
  return null
}

const viewName = (v: CameraView) => (v === 'front' ? 'Front view' : 'Side view')
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function medianLine(label: string, values: (number | null)[], fmt: (v: number) => string): MeasurementLine | null {
  const m = median(values.filter((v): v is number => v !== null))
  return m === null ? null : { label, value: `${fmt(m)} (median per rep)` }
}

/** Builds the feedback report for a finished session. Pure function, no side effects. */
export function buildFeedback(s: SessionSummary): FeedbackReport {
  const view = s.view
  const excludedReps: { index: number; reason: string }[] = []
  const reliable: RepRecord[] = []
  for (const r of s.repRecords) {
    const why = repReliability(r)
    if (why) excludedReps.push({ index: r.index, reason: why })
    else reliable.push(r)
  }
  const visValues = s.repRecords.map((r) => r.keyVisibilityMean).filter((v): v is number => v !== null)
  const meanVisibility = visValues.length ? visValues.reduce((a, b) => a + b, 0) / visValues.length : null
  const canGiveFeedback = reliable.length >= RELIABILITY.minReliableReps
  const lowSessionTracking = s.trackedShare < RELIABILITY.minSessionTrackedShare

  const level: ReliabilityLevel = !canGiveFeedback ? 'insufficient' : lowSessionTracking || excludedReps.length > 0 ? 'reduced' : 'good'
  const notes: string[] = []
  if (s.reps === 0) notes.push('No complete squats were counted.')
  else if (!canGiveFeedback)
    notes.push(`Only ${reliable.length} of ${s.reps} counted reps had reliable tracking. At least ${RELIABILITY.minReliableReps} are needed, so no movement feedback is given.`)
  if (excludedReps.length > 0 && canGiveFeedback)
    notes.push(`${plural(excludedReps.length, 'rep')} left out of the feedback because tracking was unreliable.`)
  if (lowSessionTracking && s.reps > 0) notes.push(`Your full body was tracked in ${Math.round(s.trackedShare * 100)}% of the session, so some movement may have been missed.`)
  if (s.cancelledReps > 0) notes.push(`${plural(s.cancelledReps, 'squat')} not counted because tracking was lost or the movement was too fast or too slow.`)

  const sessionUncertainty: string[] = []
  if (lowSessionTracking) sessionUncertainty.push(`Tracking covered only ${Math.round(s.trackedShare * 100)}% of the session.`)
  if (excludedReps.length > 0) sessionUncertainty.push(`Based on ${reliable.length} of ${s.reps} reps; the others had unreliable tracking.`)
  if (view === 'side' && s.nearSide) sessionUncertainty.push(`Only your ${s.nearSide} side, nearest the camera, was measured.`)

  // Findings, from the per-rep observations of reliable reps only.
  const findings: Finding[] = []
  const heelReps = reliable.filter((r) => r.side?.heelLift != null)
  const heelMeasurable = view === 'side' && reliable.length > 0 && heelReps.length / reliable.length >= RELIABILITY.minHeelMeasuredShare
  if (canGiveFeedback) {
    for (const id of Object.keys(OBSERVATION_DEFS) as ObservationId[]) {
      const def = OBSERVATION_DEFS[id]
      if (!CATEGORY_INFO[def.category].views.includes(view)) continue
      if (id === 'heel-lift' && !heelMeasurable) continue
      const checked = id === 'heel-lift' ? heelReps : reliable
      const seen = checked.filter((r) => r.observations.some((o) => o.id === id))
      if (seen.length === 0) continue
      const vals = seen.map(def.value).filter((v): v is number => v !== null)
      const med = median(vals)
      if (med === null) continue
      const consistent = seen.length >= Math.max(RELIABILITY.minConsistentReps, Math.ceil(RELIABILITY.consistentShare * checked.length))
      const uncertainty = [...sessionUncertainty]
      if (!consistent) uncertainty.unshift(`Seen in only ${seen.length} of ${checked.length} reliable reps, so it may be a one-off or measurement noise.`)
      if (Math.abs(med - def.threshold) <= RELIABILITY.borderlineMargin * def.threshold) uncertainty.push('The measured value is close to the reference value, so small tracking errors could change this result.')
      if (def.caveat) uncertainty.push(def.caveat)
      const lo = Math.min(...vals)
      const hi = Math.max(...vals)
      findings.push({
        observationId: id,
        category: def.category,
        status: consistent ? 'observed' : 'occasional',
        title: def.title,
        explanation: def.explanation,
        measurement: {
          label: def.measurementLabel,
          value: def.format(med),
          raw: med,
          range: vals.length > 1 && hi - lo > 1e-9 ? `${def.format(lo)} – ${def.format(hi)}` : null,
          reference: def.reference,
        },
        repsSeen: seen.length,
        repsChecked: checked.length,
        uncertainty,
        exerciseIds: [],
      })
    }
    findings.sort((a, b) => (a.status === b.status ? b.repsSeen / b.repsChecked - a.repsSeen / a.repsChecked : a.status === 'observed' ? -1 : 1))
  }

  // Exercises: only for consistently observed findings; at most 2 per finding and 4 in total.
  const exercises: SuggestedExercise[] = []
  for (const f of findings) {
    if (f.status !== 'observed') continue
    const matches = EXERCISES_FOR_OBSERVATION[f.observationId].map(getExercise).filter((e): e is Exercise => e !== undefined).slice(0, 2)
    for (const e of matches) {
      let entry = exercises.find((x) => x.exercise.id === e.id)
      if (!entry) {
        if (exercises.length >= 4) continue
        entry = { exercise: e, reasons: [], forObservations: [] }
        exercises.push(entry)
      }
      entry.forObservations.push(f.observationId)
      entry.reasons.push(`${f.title} in ${f.repsSeen} of ${f.repsChecked} reps (${f.measurement.label.toLowerCase()}: ${f.measurement.value}).`)
      f.exerciseIds.push(e.id)
    }
  }

  const categories = CATEGORY_ORDER.map((c) => categoryResult(c, s, reliable, findings, canGiveFeedback, heelMeasurable, heelReps, excludedReps.length))

  const observed = findings.filter((f) => f.status === 'observed')
  let headline: string
  if (s.reps === 0) headline = 'No complete squats were measured, so there is no movement feedback for this session.'
  else if (!canGiveFeedback) headline = `Not enough reliable measurements for movement feedback: ${reliable.length} of ${s.reps} reps were tracked clearly, and at least ${RELIABILITY.minReliableReps} are needed.`
  else if (observed.length > 0)
    headline = `${plural(reliable.length, 'squat')} measured in the ${viewName(view)}. ${observed.length === 1 ? 'One movement pattern' : `${observed.length} movement patterns`} stood out: ${observed.map((f) => f.title.toLowerCase()).join('; ')}.`
  else headline = `${plural(reliable.length, 'squat')} measured in the ${viewName(view)}. No consistent movement pattern went past the app’s reference values for what this view can measure.`

  return {
    engineVersion: FEEDBACK_ENGINE_VERSION,
    view,
    canGiveFeedback,
    headline,
    reliability: { level, trackedShare: s.trackedShare, totalReps: s.reps, reliableReps: reliable.length, excludedReps, meanVisibility, notes },
    findings,
    categories,
    exercises,
    trackingTips: level === 'good' ? [] : TRACKING_TIPS,
  }
}

function categoryResult(
  c: FeedbackCategory,
  s: SessionSummary,
  reliable: RepRecord[],
  findings: Finding[],
  canGiveFeedback: boolean,
  heelMeasurable: boolean,
  heelReps: RepRecord[],
  excluded: number,
): CategoryResult {
  const info = CATEGORY_INFO[c]
  const base = { category: c, title: info.title }

  if (c === 'tracking') {
    const measurements: MeasurementLine[] = [
      { label: 'Full body tracked', value: `${Math.round(s.trackedShare * 100)}% of the session` },
      { label: 'Reps with reliable tracking', value: `${reliable.length} of ${s.reps}` },
    ]
    if (s.cancelledReps > 0) measurements.push({ label: 'Squats not counted (tracking or speed)', value: String(s.cancelledReps) })
    const issues = s.trackedShare < RELIABILITY.minSessionTrackedShare || excluded > 0 || s.cancelledReps > 0 || !canGiveFeedback
    return {
      ...base,
      state: issues ? 'tracking-issues' : 'tracking-ok',
      summary: issues
        ? 'Tracking was incomplete at times. Feedback below uses only the reps that were tracked clearly.'
        : 'Your body was tracked clearly for the whole set.',
      measurements,
    }
  }

  if (!info.views.includes(s.view)) return { ...base, state: 'not-in-this-view', summary: info.notInViewReason[s.view] ?? 'Not measured in this view.', measurements: [] }
  if (!canGiveFeedback) return { ...base, state: 'insufficient-data', summary: 'Not assessed: too few reps were tracked reliably.', measurements: [] }
  if (c === 'heel' && !heelMeasurable)
    return {
      ...base,
      state: 'not-measurable',
      summary: `Not assessed: the heel and toe points were clear in only ${heelReps.length} of ${reliable.length} reliable reps.`,
      measurements: [],
    }

  const measurements = categoryMeasurements(c, reliable, heelReps)
  const own = findings.filter((f) => f.category === c)
  if (own.some((f) => f.status === 'observed'))
    return { ...base, state: 'deviation', summary: own.filter((f) => f.status === 'observed').map((f) => f.title).join('. ') + '.', measurements }
  if (own.length > 0) return { ...base, state: 'occasional', summary: `${own.map((f) => f.title).join('. ')} in a few reps only.`, measurements }
  return { ...base, state: 'within-reference', summary: 'Measured; nothing went past the reference values.', measurements }
}

function categoryMeasurements(c: FeedbackCategory, reps: RepRecord[], heelReps: RepRecord[]): MeasurementLine[] {
  const D = OBSERVATION_DEFS
  const lines: (MeasurementLine | null)[] = []
  if (c === 'knee-alignment') {
    lines.push(medianLine('Inward knee movement, left', reps.map(D['knee-inward-left'].value), D['knee-inward-left'].format))
    lines.push(medianLine('Inward knee movement, right', reps.map(D['knee-inward-right'].value), D['knee-inward-right'].format))
    lines.push({ label: 'Reference', value: D['knee-inward-left'].reference })
  } else if (c === 'left-right') {
    lines.push(medianLine('Inward movement difference', reps.map(D['knee-inward-uneven'].value), D['knee-inward-uneven'].format))
    lines.push(medianLine('Knee angle difference at the bottom (2D)', reps.map(D['knee-angle-uneven'].value), D['knee-angle-uneven'].format))
    lines.push(medianLine('Hip level difference', reps.map(D['hip-uneven'].value), D['hip-uneven'].format))
  } else if (c === 'depth') {
    lines.push(medianLine('Smallest knee angle', reps.map(D['depth-above-parallel'].value), D['depth-above-parallel'].format))
    const n = { 'parallel-or-below': 0, 'near-parallel': 0, 'above-parallel': 0 }
    for (const r of reps) if (r.side?.depthCategory) n[r.side.depthCategory] += 1
    lines.push({ label: 'Depth per rep', value: `${n['parallel-or-below']} at or below parallel, ${n['near-parallel']} near parallel, ${n['above-parallel']} above parallel` })
  } else if (c === 'trunk-lean') {
    lines.push(medianLine('Largest trunk lean from vertical', reps.map(D['trunk-lean'].value), D['trunk-lean'].format))
    lines.push({ label: 'Reference', value: D['trunk-lean'].reference })
  } else if (c === 'heel') {
    lines.push(medianLine('Largest heel rise', heelReps.map(D['heel-lift'].value), D['heel-lift'].format))
    lines.push({ label: 'Reps with clear heel points', value: `${heelReps.length} of ${reps.length}` })
  }
  return lines.filter((l): l is MeasurementLine => l !== null)
}
