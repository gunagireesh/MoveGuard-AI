import type { CameraView } from '../pose/landmarks'
import modelSpec from './model/squatFormModel.json'
import { MODEL_FEATURE_NAMES, buildModelFeatures, repTrackingShare, type ModelFeatureName, type ModelFeatures } from './modelFeatures'
import type { RepRecord } from './observations'

/**
 * Phase 5 session-level squat form model (logistic regression trained in training/).
 * Status: EXPERIMENTAL BASELINE (owner review 2026-12-10). Not approved as the final classifier;
 * kept for comparison until a rep-level model trained on verified annotations is evaluated.
 * Exact port of training/predict.py: same features, same gating, same maths.
 * It describes movement patterns that resembled "good" or "bad" form videos in a
 * small public dataset. It is not a diagnosis and says nothing about injury.
 */

export interface FormModelSpec {
  name: string
  version: string
  trained_utc: string
  feature_names: string[]
  feature_views: Record<string, string>
  impute_mean: number[]
  scale_mean: number[]
  scale_std: number[]
  coef: number[]
  intercept: number
  decision: {
    threshold: number
    uncertain_band: [number, number] | number[]
    out_of_range_z: number
    min_reps: number
    min_usable_share: number
    supported_views: string[]
    reliable_views: string[]
  }
  evaluation: {
    training_counts: Record<string, { sessions: number; participants: number }>
    test: { n: number; accuracy: number; macro_f1: number }
  }
}

export type FormModelStatus = 'ok' | 'uncertain' | 'not-reliable-view' | 'insufficient-data' | 'unsupported-view'

export interface FeatureContribution {
  feature: ModelFeatureName
  value: number
  /** Contribution to the log-odds of "bad" (positive pushes towards bad). */
  logOdds: number
  /** Plain-language line built from the measured value. */
  text: string
}

export interface FormModelResult {
  status: FormModelStatus
  /** Only set when status is 'ok'. */
  label: 'good' | 'bad' | null
  /** Raw model output P(bad). Not shown as a confidence: calibration could not be verified on this small dataset. */
  pBad: number | null
  reasons: string[]
  contributions: FeatureContribution[]
  features: ModelFeatures | null
  modelVersion: string
}

const SPEC = modelSpec as unknown as FormModelSpec

const LABELS: Partial<Record<ModelFeatureName, { name: string; unit: (v: number) => string }>> = {
  peak_depth_median: { name: 'Squat depth (hip drop)', unit: (v) => `${Math.round(v * 100)}% of standing hip height` },
  rep_duration_s_median: { name: 'Rep duration', unit: (v) => `${v.toFixed(1)} s` },
  descent_s_median: { name: 'Time going down', unit: (v) => `${v.toFixed(1)} s` },
  ascent_s_median: { name: 'Time coming up', unit: (v) => `${v.toFixed(1)} s` },
  visibility_mean: { name: 'Landmark visibility', unit: (v) => v.toFixed(2) },
  front_knee_angle_median: { name: 'Knee angle at the bottom (front plane)', unit: (v) => `${Math.round(v)}°` },
  front_knee_angle_lr_diff_median: { name: 'Left/right knee angle difference', unit: (v) => `${Math.round(v)}°` },
  front_knee_inward_max_median: { name: 'Knee inward movement (negative = knees moved outward)', unit: (v) => `${v.toFixed(2)} hip widths` },
  front_knee_inward_lr_diff_median: { name: 'Left/right knee inward difference', unit: (v) => `${v.toFixed(2)} hip widths` },
  front_hip_tilt_abs_median: { name: 'Hip tilt change', unit: (v) => `${v.toFixed(2)} of leg length` },
  side_knee_angle_median: { name: 'Smallest knee angle', unit: (v) => `${Math.round(v)}°` },
  side_hip_angle_median: { name: 'Smallest hip angle', unit: (v) => `${Math.round(v)}°` },
  side_trunk_lean_median: { name: 'Trunk lean', unit: (v) => `${Math.round(v)}°` },
  side_hip_below_knee_median: { name: 'Hip height vs knee at the bottom', unit: (v) => `${v.toFixed(2)} of leg length` },
  side_heel_lift_median: { name: 'Heel lift', unit: (v) => `${v.toFixed(3)} of leg length` },
}

/** Throws if the bundled model does not match the feature order this code builds. */
export function checkSpec(spec: FormModelSpec = SPEC): void {
  const n = MODEL_FEATURE_NAMES.length
  const ok =
    spec.feature_names.length === n &&
    spec.feature_names.every((name, i) => name === MODEL_FEATURE_NAMES[i]) &&
    [spec.impute_mean, spec.scale_mean, spec.scale_std, spec.coef].every((a) => a.length === n && a.every(Number.isFinite))
  if (!ok) throw new Error('squatFormModel.json does not match MODEL_FEATURE_NAMES (re-run training/export_model.py)')
}

const appliesTo = (spec: FormModelSpec, name: string, view: string) => spec.feature_views[name] === 'all' || spec.feature_views[name] === view

export function predictFromFeatures(features: ModelFeatures, view: CameraView, repCount: number, trackingShare: number, spec: FormModelSpec = SPEC): FormModelResult {
  checkSpec(spec)
  const d = spec.decision
  const base: Pick<FormModelResult, 'label' | 'pBad' | 'contributions' | 'features' | 'modelVersion'> = { label: null, pBad: null, contributions: [], features: null, modelVersion: spec.version }
  if (!d.supported_views.includes(view)) {
    return { ...base, status: 'unsupported-view', reasons: [`The form model supports ${d.supported_views.join(' and ')} view only.`] }
  }
  const reasons: string[] = []
  if (repCount < d.min_reps) reasons.push(`Only ${repCount} counted rep${repCount === 1 ? '' : 's'}; at least ${d.min_reps} are needed.`)
  if (!(trackingShare >= d.min_usable_share)) {
    reasons.push(`Full-body tracking during reps was ${Math.round(trackingShare * 100)}%; at least ${Math.round(d.min_usable_share * 100)}% is needed.`)
  }
  if (reasons.length) return { ...base, status: 'insufficient-data', reasons }

  const names = spec.feature_names as ModelFeatureName[]
  const x = names.map((n) => features[n])
  const required = names.map((n, i) => ({ n, i })).filter(({ n }) => appliesTo(spec, n, view) && n !== 'side_heel_lift_median')
  const missing = required.filter(({ i }) => x[i] === null).map(({ n }) => LABELS[n]?.name ?? n)
  if (missing.length) {
    return { ...base, features, status: 'insufficient-data', reasons: [`Could not measure: ${missing.join(', ')}.`] }
  }
  const z = x.map((v, i) => ((v ?? spec.impute_mean[i]) - spec.scale_mean[i]) / spec.scale_std[i])
  const logit = z.reduce((s, zi, i) => s + zi * spec.coef[i], spec.intercept)
  const pBad = 1 / (1 + Math.exp(-logit))

  const contributions: FeatureContribution[] = names
    .map((n, i) => ({ n, i }))
    .filter(({ n, i }) => n !== 'view_side' && appliesTo(spec, n, view) && x[i] !== null)
    .map(({ n, i }) => {
      const v = x[i] as number
      const label = LABELS[n]
      const typical = spec.scale_mean[i]
      const dir = z[i] * spec.coef[i] > 0 ? 'bad' : 'good'
      const text = label
        ? `${label.name}: ${label.unit(v)} (${v > typical ? 'above' : 'below'} the training average of ${label.unit(typical)}), which pointed towards "${dir}"`
        : `${n}: ${v}`
      return { feature: n, value: v, logOdds: z[i] * spec.coef[i], text }
    })
    .sort((a, b) => Math.abs(b.logOdds) - Math.abs(a.logOdds))
    .slice(0, 3)

  const far = required.filter(({ i }) => Math.abs(z[i]) > d.out_of_range_z).map(({ n }) => LABELS[n]?.name ?? n)
  const [lo, hi] = d.uncertain_band
  const common = { pBad, contributions, features, modelVersion: spec.version }
  if (!d.reliable_views.includes(view)) {
    return { ...common, label: null, status: 'not-reliable-view', reasons: ['In testing, the model could not reliably tell good and bad sessions apart from this view, so no form result is given. Use the Front view for the model result.'] }
  }
  if (far.length) {
    return { ...common, label: null, status: 'uncertain', reasons: [`Some measurements were outside the range the model was trained on: ${far.join(', ')}.`] }
  }
  if (pBad > lo && pBad < hi) {
    return { ...common, label: null, status: 'uncertain', reasons: ['The measurements were between typical good and bad sessions.'] }
  }
  return { ...common, label: pBad >= d.threshold ? 'bad' : 'good', status: 'ok', reasons: [] }
}

export function predictSessionForm(reps: RepRecord[], view: CameraView, spec: FormModelSpec = SPEC): FormModelResult {
  return predictFromFeatures(buildModelFeatures(reps, view), view, reps.length, repTrackingShare(reps), spec)
}

const fitCounts = ['train', 'val'].map((k) => SPEC.evaluation.training_counts[k]).filter((c) => c !== undefined)

export const FORM_MODEL_INFO = {
  version: SPEC.version,
  trainingSessions: fitCounts.reduce((s, c) => s + c.sessions, 0),
  trainingParticipants: fitCounts.reduce((s, c) => s + c.participants, 0),
  trainedUtc: SPEC.trained_utc,
  testSessions: SPEC.evaluation.test.n,
  testAccuracy: SPEC.evaluation.test.accuracy,
  testMacroF1: SPEC.evaluation.test.macro_f1,
}
