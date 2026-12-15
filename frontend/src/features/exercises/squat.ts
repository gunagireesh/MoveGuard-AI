import { SquatAnalyzer, type SessionSummary } from '../squat/analyzer'
import type { ObservationId, RepRecord } from '../squat/observations'
import type { CameraView } from '../pose/landmarks'
import type { Analyzer, Metric, ObsCode, RepResult, Result, Snapshot } from './types'
import { countCodes, round } from './common'

/** The existing squat analyzer (features/squat), wrapped in the common interface. Its rules are unchanged. */
const CODE: Record<ObservationId, ObsCode> = {
  'knee-inward-left': 'knees_in', 'knee-inward-right': 'knees_in', 'knee-inward-uneven': 'side_difference', 'knee-angle-uneven': 'side_difference',
  'hip-uneven': 'hips_uneven', 'depth-above-parallel': 'go_lower', 'trunk-lean': 'trunk_forward', 'heel-lift': 'heels_up',
}
const squatCodes = (r: RepRecord): ObsCode[] => [...new Set(r.observations.map((o) => CODE[o.id]))]

function squatRep(r: RepRecord): RepResult {
  const values: Metric[] = []
  const add = (code: string, v: number | null | undefined) => {
    if (typeof v === 'number' && Number.isFinite(v)) values.push({ code, value: round(v, 1), unit: 'deg' })
  }
  add('knee_angle', r.side?.minKneeAngle)
  add('hip_angle', r.side?.minHipAngle)
  add('trunk_lean', r.side?.maxTrunkLean)
  add('knee_front_left', r.front?.minKneeAngle.left)
  add('knee_front_right', r.front?.minKneeAngle.right)
  return { index: r.index, side: null, durationMs: Math.round(r.durationMs), depth: round(r.peakDepth * 100, 1), values, codes: squatCodes(r) }
}

/** Also used for sessions saved by older versions of the app. */
export function squatResult(s: SessionSummary): Result {
  const repRecords = s.repRecords.map(squatRep)
  const metrics: Metric[] = []
  const add = (code: string, v: number | null) => v !== null && metrics.push({ code, value: round(v, 1), unit: 'deg' })
  if (s.view === 'side') add('knee_angle', s.avgKneeAngle.left ?? s.avgKneeAngle.right)
  else {
    add('knee_front_left', s.avgKneeAngle.left)
    add('knee_front_right', s.avgKneeAngle.right)
  }
  add('hip_angle', s.avgHipAngle)
  add('trunk_lean', s.avgMaxTrunkLean)
  return { reps: s.reps, sideReps: null, holdMs: null, trackedShare: s.trackedShare, repRecords, metrics, observations: countCodes(repRecords), notCounted: s.shallowAttempts + s.cancelledReps, squat: s }
}

const PHASE = { 'not-ready': 'waiting', standing: 'ready', descending: 'lowering', bottom: 'lowering', ascending: 'rising' } as const

export class SquatModule implements Analyzer {
  private readonly a: SquatAnalyzer
  constructor(view: CameraView, startT: number) {
    this.a = new SquatAnalyzer(view, startT)
  }
  push: Analyzer['push'] = (lm, t, w, h) => this.a.push(lm, t, w, h)
  snapshot(t: number): Snapshot {
    const s = this.a.snapshot(t)
    const live: Metric[] = []
    const knee = s.kneeAngle.left ?? s.kneeAngle.right
    if (knee !== null) live.push({ code: s.view === 'side' ? 'knee_angle' : 'knee_front_left', value: Math.round(knee), unit: 'deg' })
    if (s.trunkLean !== null) live.push({ code: 'trunk_lean', value: Math.round(s.trunkLean), unit: 'deg' })
    const n = s.shallowAttempts + s.cancelledReps
    return {
      reps: s.reps, sideReps: null, holdMs: null, phase: PHASE[s.phase], quality: s.quality,
      issue: s.quality === 'none' ? 'no_person' : s.quality === 'wrong-view' ? 'wrong_view' : s.quality === 'partial' ? 'body_hidden' : null,
      trackedShare: s.trackedShare,
      // Squat observations are judged per finished rep, so the cue is about the last rep.
      cues: s.lastRep ? squatCodes(s.lastRep) : [],
      miss: n ? { n, code: s.shallowAttempts ? 'too_shallow' : 'lost' } : null,
      live, squat: s,
    }
  }
  finish(t: number): Result {
    return squatResult(this.a.finish(t))
  }
}
