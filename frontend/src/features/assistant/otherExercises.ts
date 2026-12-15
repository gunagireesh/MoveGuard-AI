import type { Analyzer, ExerciseDef, Metric, Snapshot } from '../exercises/types'
import { translate } from '../../i18n'
import type { Key } from '../../i18n/en'
import { findItem } from '../library/catalogue'
import type { WorkoutRecord } from '../workouts/types'
import { emptyContext, type WorkoutContext } from './context'

/** Context and built-in answers for every exercise except the squat, which has its own detailed ones. English, like all built-in answers. */
const en = (prefix: string, code: string) => translate('en', `${prefix}.${code}` as Key)
const measured = (m: Metric[]) => m.map((x) => ({ name: en('metric', x.code), value: x.value, unit: x.unit }))

export function contextFromSnapshot(def: ExerciseDef, s: ReturnType<Analyzer['snapshot']> & Snapshot, elapsedMs: number, targetReps: number): WorkoutContext {
  return {
    ...emptyContext(targetReps, 'any'), exercise: en('ex', def.id), source: 'live-session', durationSec: Math.round(elapsedMs / 1000),
    reps: def.mode === 'reps' ? s.reps : null, repsRemaining: def.mode === 'reps' ? Math.max(0, targetReps - s.reps) : null,
    phase: s.phase, trackingQuality: s.quality, trackedSharePct: Math.round(s.trackedShare * 100), trackingIssues: s.issue ? [en('issue', s.issue)] : [],
    holdSec: s.holdMs === null ? null : Math.round(s.holdMs / 1000), sideReps: s.sideReps, measurements: measured(s.live), corrections: s.cues.map((c) => en('cue', c)), limitations: def.limits.slice(0, 6),
  }
}

export function contextFromWorkout(w: WorkoutRecord, limits: string[]): WorkoutContext {
  return {
    ...emptyContext(w.targetReps ?? 0, 'any'), exercise: findItem(w.exercise)?.name ?? w.exercise, source: 'finished-session', view: w.view, durationSec: Math.round(w.durationMs / 1000),
    reps: w.reps || w.targetReps ? w.reps : null, repsRemaining: w.targetReps ? Math.max(0, w.targetReps - w.reps) : null,
    trackedSharePct: w.trackedShare === null ? null : Math.round(w.trackedShare * 100), holdSec: w.holdMs === null ? null : Math.round(w.holdMs / 1000), sideReps: w.sideReps,
    measurements: measured(w.metrics), sessionObservations: w.observations.map((o) => ({ text: en('obs', o.code), reps: o.seen })), limitations: limits.slice(0, 6),
  }
}

export function otherExerciseAnswer(question: string, c: WorkoutContext): string | null {
  const q = question.toLowerCase()
  const when = c.source === 'live-session' ? 'So far' : 'In your last workout'
  if (/\brep|how many|left|remaining|target|progress|hold|how am i doing/.test(q)) {
    if (c.holdSec != null) return `${when} you held for ${c.holdSec} seconds (${c.exercise}).`
    if (c.reps !== null) return `${when} you did ${c.reps}${c.targetReps ? ` of ${c.targetReps}` : ''} reps (${c.exercise}).${c.repsRemaining ? ` ${c.repsRemaining} left.` : ''}${c.sideReps ? ` Left leg ${c.sideReps.left}, right leg ${c.sideReps.right}.` : ''}`
    return c.durationSec === null ? null : `${when} you moved for ${Math.round(c.durationSec / 60)} minutes (${c.exercise}).`
  }
  if (/\bform|feedback|wrong|mistake|improve|correct/.test(q)) {
    const seen = c.source === 'live-session' ? (c.corrections ?? []) : c.sessionObservations.map((o) => o.text)
    return seen.length ? `The camera noticed: ${seen.join('; ')}. This is a movement observation, not a diagnosis.` : 'The camera noticed nothing to correct. It can only see part of your form.'
  }
  if (/\bangle|measure|number|steps|cadence/.test(q) && c.measurements?.length) return `${c.measurements.map((m) => `${m.name}: ${m.value}${m.unit === 'deg' ? '°' : ` ${m.unit}`}`.trim()).join(', ')}.`
  return null
}
