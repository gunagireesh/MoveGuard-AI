import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import type { CameraView } from '../pose/landmarks'
import type { LiveSnapshot, SessionSummary } from '../squat/analyzer'
import type { Side } from '../squat/measure'

export const EXERCISE_IDS = ['squat', 'push-up', 'lunge', 'plank', 'deadlift', 'yoga', 'running'] as const
export type ExerciseId = (typeof EXERCISE_IDS)[number]
export const YOGA_POSES = ['mountain', 'tree', 'warrior2', 'chair', 'downdog'] as const
export type YogaPose = (typeof YOGA_POSES)[number]

/**
 * Movement observation codes. They describe what the camera saw, never an injury or a diagnosis.
 * Each has an `obs.<code>` text (report) and a `cue.<code>` text (short correction) in every language.
 */
export const OBS_CODES = [
  'knees_in', 'side_difference', 'hips_uneven', 'go_lower', 'trunk_forward', 'heels_up',
  'body_sag', 'hips_high', 'hands_forward',
  'torso_sway', 'knee_past_toes',
  'plank_sway',
  'squatty_hinge', 'lean_back',
  'run_lean',
  'stand_tall', 'level_shoulders', 'straight_leg', 'foot_off_knee', 'hips_level', 'bend_front_knee', 'arms_level', 'bend_knees', 'raise_arms', 'lift_hips', 'straight_arms',
] as const
export type ObsCode = (typeof OBS_CODES)[number]

/** Why nothing is being counted right now. Texts: `issue.<code>`. */
export type IssueCode = 'no_person' | 'body_hidden' | 'wrong_view' | 'get_in_position'
/** Why the last movement did not count. Texts: `miss.<code>`. */
export type MissCode = 'too_shallow' | 'step_longer' | 'hinge_more' | 'lost'
export type Phase = 'ready' | 'lowering' | 'rising' | 'holding' | 'moving' | 'waiting'
export type Quality = 'good' | 'partial' | 'none' | 'wrong-view'

export interface Metric {
  /** Text: `metric.<code>`. */
  code: string
  value: number
  unit: 'deg' | '%' | 's' | 'spm' | ''
}

export interface RepResult {
  index: number
  side: Side | null
  durationMs: number
  /** The measurement the rep was counted on (for example the smallest elbow angle). */
  depth: number
  values: Metric[]
  codes: ObsCode[]
}

export interface Snapshot {
  reps: number
  sideReps: Record<Side, number> | null
  /** Total time held in position, for holds. */
  holdMs: number | null
  phase: Phase
  quality: Quality
  issue: IssueCode | null
  trackedShare: number
  /** Corrections that apply right now, most important first. */
  cues: ObsCode[]
  /** Changes each time a movement was not counted, so the app can say why once. */
  miss: { n: number; code: MissCode } | null
  live: Metric[]
  squat?: LiveSnapshot
}

export interface Result {
  reps: number
  sideReps: Record<Side, number> | null
  holdMs: number | null
  trackedShare: number
  repRecords: RepResult[]
  metrics: Metric[]
  observations: { code: ObsCode; seen: number; total: number }[]
  notCounted: number
  squat?: SessionSummary
}

/** Every exercise module implements this. Times are performance.now() milliseconds. */
export interface Analyzer {
  push(landmarks: NormalizedLandmark[] | undefined, t: number, width: number, height: number): void
  snapshot(t: number): Snapshot
  finish(t: number): Result
}

export interface ExerciseDef {
  id: ExerciseId
  /** reps = counts repetitions, hold = times a position, time = plain timer with optional extras. */
  mode: 'reps' | 'hold' | 'time'
  views: CameraView[]
  /** Landmarks that must be visible, for the documentation and the help panel. */
  landmarks: string
  /** What is measured, and what is only assumed or not measured at all. English, shown under "What the camera can see". */
  measures: string[]
  limits: string[]
  /** The possible-fall check-in only makes sense for upright exercises. */
  fallCheck: boolean
  create(view: CameraView, startT: number, pose?: YogaPose): Analyzer
}
