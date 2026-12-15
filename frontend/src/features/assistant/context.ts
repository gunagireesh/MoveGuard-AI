import type { LiveSnapshot, SessionSummary } from '../squat/analyzer'
import type { DepthCategory, RepRecord } from '../squat/observations'
import type { TargetDepth } from '../profile/profileStore'

/**
 * The workout facts the assistant may use. Built only from values the app actually measured;
 * null means "not measured". This is what gets sent to the AI service (never camera frames).
 */
export interface WorkoutContext {
  /** 'bodyweight squat', or the English name of another exercise. */
  exercise: string
  source: 'live-session' | 'finished-session' | 'none'
  view: 'front' | 'side' | null
  durationSec: number | null
  reps: number | null
  targetReps: number
  repsRemaining: number | null
  shallowAttempts: number | null
  phase: string | null
  trackingQuality: 'good' | 'partial' | 'none' | 'wrong-view' | null
  trackedSharePct: number | null
  trackingIssues: string[]
  /** Front view: 2D front-plane angles (not true knee bend). Side view: near side flexion angle. */
  kneeAngleDeg: { left: number | null; right: number | null; kind: 'front-plane-2d' | 'side-flexion' | null }
  hipAngleDeg: number | null
  trunkLeanDeg: number | null
  targetDepth: TargetDepth
  /** Last counted rep: depth (side view), its smallest knee / hip angle, and rule observations. */
  lastRep: { index: number; depthCategory: DepthCategory | null; minKneeDeg: { left: number | null; right: number | null } | null; minHipDeg: number | null; observations: string[] } | null
  /** Finished session: observations and how many counted reps showed them. */
  sessionObservations: { text: string; reps: number }[]
  limitations: string[]
  /** Other exercises only (see otherExercises.ts). */
  holdSec?: number | null
  sideReps?: { left: number; right: number } | null
  measurements?: { name: string; value: number; unit: string }[]
  corrections?: string[]
}

function repInfo(rep: RepRecord): NonNullable<WorkoutContext['lastRep']> {
  const side = rep.side
  const knee = rep.front ? { left: r(rep.front.minKneeAngle.left), right: r(rep.front.minKneeAngle.right) } : side ? { left: side.side === 'left' ? r(side.minKneeAngle) : null, right: side.side === 'right' ? r(side.minKneeAngle) : null } : null
  return { index: rep.index, depthCategory: side?.depthCategory ?? null, minKneeDeg: knee, minHipDeg: r(side?.minHipAngle), observations: rep.observations.map((o) => o.text) }
}

const r = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v))

export function emptyContext(targetReps: number, targetDepth: TargetDepth): WorkoutContext {
  return {
    exercise: 'bodyweight squat',
    source: 'none',
    view: null,
    durationSec: null,
    reps: null,
    targetReps,
    repsRemaining: null,
    shallowAttempts: null,
    phase: null,
    trackingQuality: null,
    trackedSharePct: null,
    trackingIssues: [],
    kneeAngleDeg: { left: null, right: null, kind: null },
    hipAngleDeg: null,
    trunkLeanDeg: null,
    targetDepth,
    lastRep: null,
    sessionObservations: [],
    limitations: [],
  }
}

export function contextFromLive(live: LiveSnapshot, targetReps: number, targetDepth: TargetDepth): WorkoutContext {
  const last = live.lastRep
  return {
    ...emptyContext(targetReps, targetDepth),
    source: 'live-session',
    view: live.view,
    durationSec: Math.round(live.elapsedMs / 1000),
    reps: live.reps,
    repsRemaining: Math.max(0, targetReps - live.reps),
    shallowAttempts: live.shallowAttempts,
    phase: live.phase,
    trackingQuality: live.quality,
    trackedSharePct: Math.round(live.trackedShare * 100),
    trackingIssues: live.qualityIssues.slice(0, 4),
    kneeAngleDeg: { left: r(live.kneeAngle.left), right: r(live.kneeAngle.right), kind: live.view === 'front' ? 'front-plane-2d' : 'side-flexion' },
    hipAngleDeg: r(live.hipAngle),
    trunkLeanDeg: r(live.trunkLean),
    lastRep: last ? repInfo(last) : null,
  }
}

export function contextFromSummary(s: SessionSummary, targetReps: number, targetDepth: TargetDepth): WorkoutContext {
  const last = s.repRecords.at(-1)
  return {
    ...emptyContext(targetReps, targetDepth),
    source: 'finished-session',
    view: s.view,
    durationSec: Math.round(s.durationMs / 1000),
    reps: s.reps,
    repsRemaining: Math.max(0, targetReps - s.reps),
    shallowAttempts: s.shallowAttempts,
    trackedSharePct: Math.round(s.trackedShare * 100),
    kneeAngleDeg: { left: r(s.avgKneeAngle.left), right: r(s.avgKneeAngle.right), kind: s.kneeAngleKind === 'front-plane' ? 'front-plane-2d' : 'side-flexion' },
    hipAngleDeg: r(s.avgHipAngle),
    trunkLeanDeg: r(s.avgMaxTrunkLean),
    lastRep: last ? repInfo(last) : null,
    sessionObservations: s.deviations.map((d) => ({ text: d.text, reps: d.reps })),
    limitations: s.limitations.slice(0, 6),
  }
}

/** One-line description for the chat header, e.g. "Live: 8 of 12 reps · tracking good". */
export function describeContext(c: WorkoutContext): string {
  if (c.source === 'none') return 'No workout data yet: answers are general.'
  const reps = c.reps !== null ? `${c.reps} of ${c.targetReps} reps` : 'reps not measured'
  const q = c.trackingQuality ? ` · tracking ${c.trackingQuality}` : c.trackedSharePct !== null ? ` · ${c.trackedSharePct}% tracked` : ''
  return `${c.source === 'live-session' ? 'Live session' : 'Last finished session'}: ${reps}${q}`
}
