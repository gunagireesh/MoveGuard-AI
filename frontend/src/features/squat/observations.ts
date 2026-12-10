import type { CameraView } from '../pose/landmarks'
import type { Side } from './measure'

/**
 * Movement observations for one rep. These describe what the camera saw. They
 * are not diagnoses and say nothing about injury risk.
 * Every threshold is listed here so it can be reviewed and tuned in one place.
 */
export const OBSERVATION_THRESHOLDS = {
  /** Front: knee moved this many hip widths further inside the ankle than when standing. */
  kneeInward: 0.15,
  /** Front: left and right inward movement differ by this many hip widths. */
  kneeInwardDifference: 0.12,
  /** Front: left and right front-plane knee angles differ by this many degrees at the bottom. */
  kneeAngleDifference: 12,
  /** Front: one hip dropped lower than the other by this share of leg length (vs standing). */
  hipTilt: 0.05,
  /** Side: trunk leaned more than this from vertical (degrees). */
  trunkLean: 45,
  /** Side: knee angle at or below this counts as near parallel (degrees). */
  nearParallelKnee: 100,
  /** Side: heel rose this share of leg length while the toes stayed down. */
  heelLift: 0.03,
  /** Side: toes moved less than this share of leg length (so the whole foot did not just shift). */
  toeStill: 0.015,
  /** Side: heel needs reliable landmarks in at least this share of the rep's frames. */
  heelCoverage: 0.7,
} as const

export type ObservationId =
  | 'knee-inward-left'
  | 'knee-inward-right'
  | 'knee-inward-uneven'
  | 'knee-angle-uneven'
  | 'hip-uneven'
  | 'depth-above-parallel'
  | 'trunk-lean'
  | 'heel-lift'

export interface Observation {
  id: ObservationId
  /** Short plain-language observation, e.g. "Left knee moved inward over the foot". */
  text: string
  /** The measured value behind it, e.g. "0.21 hip widths". */
  detail: string
}

export interface FrontRepMetrics {
  /** Smallest front-plane knee angle during the rep (2D, not true flexion). */
  minKneeAngle: { left: number | null; right: number | null }
  /** Largest inward knee movement vs standing, in hip widths. */
  maxKneeInward: { left: number | null; right: number | null }
  /** Largest change in hip tilt vs standing, share of leg length (signed: + = left hip lower). */
  maxHipTilt: number | null
}

export type DepthCategory = 'parallel-or-below' | 'near-parallel' | 'above-parallel'

export interface SideRepMetrics {
  side: Side
  minKneeAngle: number | null
  minHipAngle: number | null
  maxTrunkLean: number | null
  /** Max of (hip y − knee y) / leg length; ≥ 0 means the hip reached knee height. */
  maxHipBelowKnee: number | null
  depthCategory: DepthCategory | null
  /** Largest heel rise vs standing (leg lengths), or null when heels were not reliably visible. */
  heelLift: number | null
  /** Toe movement at the moment of largest heel rise (leg lengths). */
  toeShift: number | null
}

export interface RepRecord {
  index: number
  view: CameraView
  durationMs: number
  /** Rep start to the deepest point, and deepest point back to standing (ms). */
  descentMs: number
  ascentMs: number
  /** Hip descent ratio at the deepest point (see repCounter). */
  peakDepth: number
  /** Frames between rep start and end, and how many of them had complete, usable tracking. */
  frames: number
  usableFrames: number
  /** Mean MediaPipe visibility of the key landmarks over the rep's frames, or null if none were detected. */
  keyVisibilityMean: number | null
  front: FrontRepMetrics | null
  side: SideRepMetrics | null
  observations: Observation[]
}

const SIDE_NAME: Record<Side, string> = { left: 'Left', right: 'Right' }
const f2 = (n: number) => n.toFixed(2)
const deg = (n: number) => `${Math.round(n)}°`

export function depthCategory(minKneeAngle: number | null, maxHipBelowKnee: number | null): DepthCategory | null {
  if (maxHipBelowKnee !== null && maxHipBelowKnee >= 0) return 'parallel-or-below'
  if (minKneeAngle === null) return null
  return minKneeAngle <= OBSERVATION_THRESHOLDS.nearParallelKnee ? 'near-parallel' : 'above-parallel'
}

export function frontObservations(m: FrontRepMetrics): Observation[] {
  const T = OBSERVATION_THRESHOLDS
  const out: Observation[] = []
  for (const s of ['left', 'right'] as const) {
    const v = m.maxKneeInward[s]
    if (v !== null && v >= T.kneeInward) {
      out.push({ id: `knee-inward-${s}`, text: `${SIDE_NAME[s]} knee moved inward relative to the ankle`, detail: `${f2(v)} hip widths further in than when standing` })
    }
  }
  const { left: il, right: ir } = m.maxKneeInward
  if (il !== null && ir !== null && Math.abs(il - ir) >= T.kneeInwardDifference) {
    const more = il > ir ? 'left' : 'right'
    out.push({ id: 'knee-inward-uneven', text: `Knees moved differently: the ${more} knee travelled inward more`, detail: `difference ${f2(Math.abs(il - ir))} hip widths` })
  }
  const { left: al, right: ar } = m.minKneeAngle
  if (al !== null && ar !== null && Math.abs(al - ar) >= T.kneeAngleDifference) {
    out.push({ id: 'knee-angle-uneven', text: 'Left and right knee angles differed at the bottom (front plane)', detail: `left ${deg(al)}, right ${deg(ar)}` })
  }
  if (m.maxHipTilt !== null && Math.abs(m.maxHipTilt) >= T.hipTilt) {
    const lower = m.maxHipTilt > 0 ? 'left' : 'right'
    out.push({ id: 'hip-uneven', text: `Hips were uneven: the ${lower} hip dropped lower`, detail: `${f2(Math.abs(m.maxHipTilt))} of leg length` })
  }
  return out
}

export function sideObservations(m: SideRepMetrics): Observation[] {
  const T = OBSERVATION_THRESHOLDS
  const out: Observation[] = []
  if (m.depthCategory === 'above-parallel' && m.minKneeAngle !== null) {
    out.push({ id: 'depth-above-parallel', text: 'Hips stayed above knee height (partial depth)', detail: `smallest knee angle ${deg(m.minKneeAngle)}` })
  }
  if (m.maxTrunkLean !== null && m.maxTrunkLean > T.trunkLean) {
    out.push({ id: 'trunk-lean', text: 'Torso leaned forward noticeably', detail: `up to ${deg(m.maxTrunkLean)} from vertical` })
  }
  if (m.heelLift !== null && m.heelLift >= T.heelLift && (m.toeShift ?? 0) < T.toeStill) {
    out.push({ id: 'heel-lift', text: 'Heel appeared to lift off the floor (possible)', detail: `rose ${f2(m.heelLift)} of leg length` })
  }
  return out
}
