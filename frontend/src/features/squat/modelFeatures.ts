import type { CameraView } from '../pose/landmarks'
import type { RepRecord } from './observations'

/**
 * Session features for the Phase 5 form model. TypeScript twin of training/features.py
 * (session_features): same names, same order, same aggregation. The order must match
 * `feature_names` in model/squatFormModel.json; formModel.ts checks that at load time.
 */
export const MODEL_FEATURE_NAMES = [
  'view_side',
  'peak_depth_median',
  'rep_duration_s_median',
  'descent_s_median',
  'ascent_s_median',
  'visibility_mean',
  'front_knee_angle_median',
  'front_knee_angle_lr_diff_median',
  'front_knee_inward_max_median',
  'front_knee_inward_lr_diff_median',
  'front_hip_tilt_abs_median',
  'side_knee_angle_median',
  'side_hip_angle_median',
  'side_trunk_lean_median',
  'side_hip_below_knee_median',
  'side_heel_lift_median',
] as const

export type ModelFeatureName = (typeof MODEL_FEATURE_NAMES)[number]
/** null = could not be measured (or does not apply to this view). */
export type ModelFeatures = Record<ModelFeatureName, number | null>

const finite = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v)

export function median(values: Array<number | null | undefined>): number | null {
  const a = values.filter(finite).sort((x, y) => x - y)
  if (a.length === 0) return null
  const m = Math.floor(a.length / 2)
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
}

function mean(values: Array<number | null | undefined>): number | null {
  const a = values.filter(finite)
  return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null
}

function pair(a: number | null, b: number | null, fn: (a: number, b: number) => number): number | null {
  return finite(a) && finite(b) ? fn(a, b) : null
}

export function buildModelFeatures(reps: RepRecord[], view: CameraView): ModelFeatures {
  const f = Object.fromEntries(MODEL_FEATURE_NAMES.map((n) => [n, null])) as ModelFeatures
  f.view_side = view === 'side' ? 1 : 0
  f.peak_depth_median = median(reps.map((r) => r.peakDepth))
  f.rep_duration_s_median = median(reps.map((r) => r.durationMs / 1000))
  f.descent_s_median = median(reps.map((r) => r.descentMs / 1000))
  f.ascent_s_median = median(reps.map((r) => r.ascentMs / 1000))
  f.visibility_mean = mean(reps.map((r) => r.keyVisibilityMean))
  if (view === 'front') {
    const fr = reps.map((r) => r.front).filter((x) => x !== null)
    f.front_knee_angle_median = median(fr.map((m) => pair(m.minKneeAngle.left, m.minKneeAngle.right, (a, b) => (a + b) / 2)))
    f.front_knee_angle_lr_diff_median = median(fr.map((m) => pair(m.minKneeAngle.left, m.minKneeAngle.right, (a, b) => Math.abs(a - b))))
    f.front_knee_inward_max_median = median(fr.map((m) => pair(m.maxKneeInward.left, m.maxKneeInward.right, Math.max)))
    f.front_knee_inward_lr_diff_median = median(fr.map((m) => pair(m.maxKneeInward.left, m.maxKneeInward.right, (a, b) => Math.abs(a - b))))
    f.front_hip_tilt_abs_median = median(fr.map((m) => (m.maxHipTilt === null ? null : Math.abs(m.maxHipTilt))))
  } else if (view === 'side') {
    const sd = reps.map((r) => r.side).filter((x) => x !== null)
    f.side_knee_angle_median = median(sd.map((m) => m.minKneeAngle))
    f.side_hip_angle_median = median(sd.map((m) => m.minHipAngle))
    f.side_trunk_lean_median = median(sd.map((m) => m.maxTrunkLean))
    f.side_hip_below_knee_median = median(sd.map((m) => m.maxHipBelowKnee))
    f.side_heel_lift_median = median(sd.map((m) => m.heelLift))
  }
  return f
}

/** Share of rep frames with complete tracking (same as the training exclusion rule). */
export function repTrackingShare(reps: RepRecord[]): number {
  const total = reps.reduce((s, r) => s + r.frames, 0)
  return total > 0 ? reps.reduce((s, r) => s + r.usableFrames, 0) / total : 0
}
