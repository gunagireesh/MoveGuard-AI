import type { CameraView } from '../pose/landmarks'
import type { Side } from '../squat/measure'
import type { SessionSummary } from '../squat/analyzer'
import type { Metric, ObsCode, RepResult, Result, YogaPose } from '../exercises/types'

export type ConsistencyPart = 'tracking' | 'depth' | 'tempo' | 'form' | 'balance' | 'steadiness'
export interface Consistency {
  /** 0–100, or null = insufficient data. An indicator of how even the movement was. Not a medical score. */
  score: number | null
  parts: { code: ConsistencyPart; score: number }[]
  reason: 'few_reps' | 'tracking' | 'short_hold' | 'not_measured' | null
}

/** One finished workout. Measured values and what the user typed. Never video, images or audio. */
export interface WorkoutRecord {
  id: string
  /** Library id, for example "squat" or "tree-pose". */
  exercise: string
  pose: YogaPose | null
  startedAt: string
  endedAt: string
  durationMs: number
  tracking: 'camera' | 'manual'
  view: CameraView | null
  reps: number
  sideReps: Record<Side, number> | null
  holdMs: number | null
  sets: number
  targetReps: number | null
  trackedShare: number | null
  consistency: Consistency
  metrics: Metric[]
  observations: { code: ObsCode; seen: number; total: number }[]
  repRecords: RepResult[]
  notCounted: number
  /** Typed by the user. The app never estimates distance. */
  distanceM: number | null
  note: string
  /** Full squat analysis, for the detailed squat report. */
  squat?: SessionSummary
  /** Id in the older squat-only history on this device. */
  legacyId?: string
}

export type NewWorkout = { exercise: string; pose: YogaPose | null; view: CameraView; startedAt: Date; durationMs: number; targetReps: number | null; result: Result }
