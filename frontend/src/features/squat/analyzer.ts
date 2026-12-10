import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import type { CameraView } from '../pose/landmarks'
import { Smoother } from './filters'
import { meanOf } from './geometry'
import { measureFrame, type FrameMeasurement, type Side } from './measure'
import { RepCounter, type SquatPhase } from './repCounter'
import {
  OBSERVATION_THRESHOLDS,
  depthCategory,
  frontObservations,
  sideObservations,
  type DepthCategory,
  type FrontRepMetrics,
  type ObservationId,
  type RepRecord,
  type SideRepMetrics,
} from './observations'
import { suggestExercises, type Exercise } from './exerciseLibrary'
import { predictSessionForm, type FormModelResult } from './formModel'

/** The person must face the wrong way for this long before analysis pauses. */
const WRONG_VIEW_MS = 1000
/** Smoothing for angles and positions (milliseconds). */
const SIGNAL_TAU_MS = 80
/** Smoothing for the standing baseline that rep values are compared against. */
const BASELINE_TAU_MS = 300

export type TrackingQuality = 'good' | 'partial' | 'none' | 'wrong-view'

export interface LiveSnapshot {
  view: CameraView
  elapsedMs: number
  reps: number
  phase: SquatPhase
  /** Hip descent ratio right now (0 = standing), or null when not tracking. */
  depth: number | null
  shallowAttempts: number
  cancelledReps: number
  /** Front view: 2D front-plane angles for both knees. Side view: the near side only. */
  kneeAngle: { left: number | null; right: number | null }
  nearSide: Side | null
  hipAngle: number | null
  trunkLean: number | null
  quality: TrackingQuality
  /** Share of session frames with complete, usable tracking (0–1). */
  trackedShare: number
  /** Why tracking is not good right now, in plain language. */
  qualityIssues: string[]
  lastRep: RepRecord | null
}

export interface DeviationSummary {
  id: ObservationId
  text: string
  /** Number of counted reps in which it was seen. */
  reps: number
}

export interface SessionSummary {
  view: CameraView
  durationMs: number
  reps: number
  shallowAttempts: number
  cancelledReps: number
  trackedShare: number
  /** Average over counted reps of each rep's smallest knee angle. */
  avgKneeAngle: { left: number | null; right: number | null }
  kneeAngleKind: 'front-plane' | 'flexion'
  nearSide: Side | null
  avgHipAngle: number | null
  avgMaxTrunkLean: number | null
  /** Average hip descent at the deepest point (share of standing hip height). */
  avgPeakDepth: number | null
  depthBreakdown: Record<DepthCategory, number> | null
  /** Side view: reps in which heel movement could be measured. */
  heelMeasuredReps: number | null
  deviations: DeviationSummary[]
  limitations: string[]
  suggestions: Exercise[]
  repRecords: RepRecord[]
  /** Session-level form model result (Phase 5). Never a diagnosis. */
  model: FormModelResult
}

class Signals {
  private readonly map = new Map<string, Smoother>()
  push(name: string, value: number | null | undefined, t: number): number | null {
    let s = this.map.get(name)
    if (!s) {
      s = new Smoother(SIGNAL_TAU_MS)
      this.map.set(name, s)
    }
    return s.push(value ?? null, t)
  }
}

interface Baseline {
  inwardL: number | null
  inwardR: number | null
  hipTilt: number | null
  heelY: number | null
  toeY: number | null
}

interface Smoothed {
  kneeL: number | null
  kneeR: number | null
  inwardL: number | null
  inwardR: number | null
  hipTilt: number | null
  kneeSide: number | null
  hipAngle: number | null
  trunkLean: number | null
  hipBelowKnee: number | null
  heelY: number | null
  toeY: number | null
}

/** Landmarks used for the visibility feature (same list as ml/scripts/squat_features.py KEY_LANDMARKS). */
const KEY_LANDMARKS = [0, 11, 12, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]

function keyVisibility(landmarks: NormalizedLandmark[] | undefined): number | null {
  if (!landmarks || landmarks.length < 33) return null
  let sum = 0
  let n = 0
  for (const i of KEY_LANDMARKS) {
    const v = landmarks[i]?.visibility
    if (typeof v === 'number' && Number.isFinite(v)) {
      sum += v
      n += 1
    }
  }
  return n > 0 ? sum / n : null
}

const minN = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b))
const maxN = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.max(a, b))

/** Collects one rep's frames and turns them into metrics. */
class RepAccumulator {
  readonly startT: number
  private readonly base: Baseline
  private readonly side: Side | null
  private frames = 0
  private heelFrames = 0
  private kneeL: number | null = null
  private kneeR: number | null = null
  private inwardL: number | null = null
  private inwardR: number | null = null
  private tilt: number | null = null
  private kneeSide: number | null = null
  private hipAngle: number | null = null
  private trunk: number | null = null
  private hipBelowKnee: number | null = null
  private heelLift: number | null = null
  private toeShift: number | null = null
  private allFrames = 0
  private usable = 0
  private visSum = 0
  private visFrames = 0

  constructor(startT: number, base: Baseline, side: Side | null) {
    this.startT = startT
    this.base = { ...base }
    this.side = side
  }

  add(s: Smoothed, side: Side | null) {
    if (this.side !== null && side !== this.side) return // near side changed: ignore rather than mix sides
    this.frames += 1
    this.kneeL = minN(this.kneeL, s.kneeL)
    this.kneeR = minN(this.kneeR, s.kneeR)
    const b = this.base
    if (s.inwardL !== null && b.inwardL !== null) this.inwardL = maxN(this.inwardL, s.inwardL - b.inwardL)
    if (s.inwardR !== null && b.inwardR !== null) this.inwardR = maxN(this.inwardR, s.inwardR - b.inwardR)
    if (s.hipTilt !== null && b.hipTilt !== null) {
      const d = s.hipTilt - b.hipTilt
      if (this.tilt === null || Math.abs(d) > Math.abs(this.tilt)) this.tilt = d
    }
    this.kneeSide = minN(this.kneeSide, s.kneeSide)
    this.hipAngle = minN(this.hipAngle, s.hipAngle)
    this.trunk = maxN(this.trunk, s.trunkLean)
    this.hipBelowKnee = maxN(this.hipBelowKnee, s.hipBelowKnee)
    if (s.heelY !== null && s.toeY !== null) {
      this.heelFrames += 1
      if (b.heelY !== null && b.toeY !== null) {
        const lift = b.heelY - s.heelY // image y grows downwards, so a rising heel has a smaller y
        if (this.heelLift === null || lift > this.heelLift) {
          this.heelLift = lift
          this.toeShift = Math.abs(s.toeY - b.toeY)
        }
      }
    }
  }

  /** Called for every frame from rep start up to (not including) the frame that completes the rep, usable or not. */
  countFrame(usable: boolean, keyVisibility: number | null) {
    this.allFrames += 1
    if (usable) this.usable += 1
    if (keyVisibility !== null) {
      this.visSum += keyVisibility
      this.visFrames += 1
    }
  }

  finish(index: number, view: CameraView, endT: number, peakDepth: number, bottomT: number): RepRecord {
    let front: FrontRepMetrics | null = null
    let side: SideRepMetrics | null = null
    if (view === 'front') {
      front = { minKneeAngle: { left: this.kneeL, right: this.kneeR }, maxKneeInward: { left: this.inwardL, right: this.inwardR }, maxHipTilt: this.tilt }
    } else if (this.side !== null) {
      const heelOk = this.frames > 0 && this.heelFrames / this.frames >= OBSERVATION_THRESHOLDS.heelCoverage && this.heelLift !== null
      side = {
        side: this.side,
        minKneeAngle: this.kneeSide,
        minHipAngle: this.hipAngle,
        maxTrunkLean: this.trunk,
        maxHipBelowKnee: this.hipBelowKnee,
        depthCategory: depthCategory(this.kneeSide, this.hipBelowKnee),
        heelLift: heelOk ? this.heelLift : null,
        toeShift: heelOk ? this.toeShift : null,
      }
    }
    const observations = front ? frontObservations(front) : side ? sideObservations(side) : []
    return {
      index,
      view,
      durationMs: endT - this.startT,
      descentMs: bottomT - this.startT,
      ascentMs: endT - bottomT,
      peakDepth,
      frames: this.allFrames,
      usableFrames: this.usable,
      keyVisibilityMean: this.visFrames > 0 ? this.visSum / this.visFrames : null,
      front,
      side,
      observations,
    }
  }
}

/**
 * Turns a stream of real MediaPipe frames into a squat session: reps, phase,
 * joint angles, per-rep observations and a final summary. Pure TypeScript,
 * no React, so it can be unit-tested.
 */
export class SquatAnalyzer {
  readonly view: CameraView
  private readonly startT: number
  private readonly counter = new RepCounter()
  private readonly signals = new Signals()
  private readonly baseSmoothers = {
    inwardL: new Smoother(BASELINE_TAU_MS),
    inwardR: new Smoother(BASELINE_TAU_MS),
    hipTilt: new Smoother(BASELINE_TAU_MS),
    heelY: new Smoother(BASELINE_TAU_MS),
    toeY: new Smoother(BASELINE_TAU_MS),
  }
  private nearSide: Side | null = null
  private wrongViewSince: number | null = null
  private frames = 0
  private usableFrames = 0
  private acc: RepAccumulator | null = null
  private readonly reps: RepRecord[] = []
  private shallow = 0
  private cancelled = 0
  private lastT: number
  private last: { m: FrameMeasurement; s: Smoothed; quality: TrackingQuality } | null = null

  constructor(view: CameraView, startT: number) {
    this.view = view
    this.startT = startT
    this.lastT = startT
  }

  push(landmarks: NormalizedLandmark[] | undefined, t: number, width: number, height: number) {
    this.frames += 1
    this.lastT = t
    const m = measureFrame(landmarks, this.view, width, height, t, this.nearSide)
    if (m.side) this.nearSide = m.side.side

    if (m.viewMismatch) this.wrongViewSince ??= t
    else this.wrongViewSince = null
    const wrongView = this.wrongViewSince !== null && t - this.wrongViewSince >= WRONG_VIEW_MS
    const usable = m.valid && !wrongView
    if (usable) this.usableFrames += 1

    const quality: TrackingQuality = wrongView ? 'wrong-view' : usable ? 'good' : m.body.status === 'none' ? 'none' : 'partial'

    const f = usable ? m.front : null
    const sd = usable ? m.side : null
    const S = (name: string, v: number | null | undefined) => this.signals.push(name, v, t)
    const s: Smoothed = {
      kneeL: S('kneeL', f?.kneeAngle.left),
      kneeR: S('kneeR', f?.kneeAngle.right),
      inwardL: S('inwardL', f?.kneeInward.left),
      inwardR: S('inwardR', f?.kneeInward.right),
      hipTilt: S('hipTilt', f?.hipTilt),
      kneeSide: S('kneeSide', sd?.kneeAngle),
      hipAngle: S('hipAngle', sd?.hipAngle),
      trunkLean: S('trunkLean', sd?.trunkLean),
      hipBelowKnee: S('hipBelowKnee', sd?.hipBelowKnee),
      heelY: S('heelY', sd?.heel?.heelY),
      toeY: S('toeY', sd?.heel?.toeY),
    }
    this.last = { m, s, quality }

    const events = this.counter.update(usable ? m.hipHeight : null, t)
    const keyVis = keyVisibility(landmarks)

    if (usable && this.counter.phase === 'standing') {
      const b = this.baseSmoothers
      for (const key of ['inwardL', 'inwardR', 'hipTilt', 'heelY', 'toeY'] as const) {
        const v = s[key]
        if (v !== null) b[key].push(v, t) // skip gaps instead of resetting the baseline
      }
    }

    for (const ev of events) {
      if (ev.type === 'rep-start') {
        const b = this.baseSmoothers
        this.acc = new RepAccumulator(
          ev.t,
          { inwardL: b.inwardL.current, inwardR: b.inwardR.current, hipTilt: b.hipTilt.current, heelY: b.heelY.current, toeY: b.toeY.current },
          this.view === 'side' ? this.nearSide : null,
        )
      } else if (ev.type === 'rep') {
        if (this.acc) {
          this.reps.push(this.acc.finish(ev.count, this.view, ev.endT, ev.peakDepth, ev.bottomT))
        }
        this.acc = null
      } else if (ev.type === 'shallow') {
        this.shallow += 1
        this.acc = null
      } else if (ev.type === 'cancelled') {
        this.cancelled += 1
        this.acc = null
      }
    }

    if (this.acc) this.acc.countFrame(usable, keyVis)
    if (this.acc && usable && this.counter.inRep) this.acc.add(s, sd?.side ?? null)
  }

  snapshot(now: number = this.lastT): LiveSnapshot {
    const last = this.last
    const s = last?.s
    const side = this.view === 'side' ? this.nearSide : null
    const qualityIssues: string[] = []
    if (last) {
      if (last.quality === 'wrong-view') {
        qualityIssues.push(this.view === 'front' ? 'You seem to be turned sideways. Face the camera, or switch to Side view.' : 'You seem to be facing the camera. Turn side-on, or switch to Front view.')
      } else if (last.quality !== 'good') {
        qualityIssues.push(...last.m.body.issues)
        if (last.m.body.status === 'full') qualityIssues.push('Key joints are not clearly visible')
      }
    }
    return {
      view: this.view,
      elapsedMs: Math.max(0, now - this.startT),
      reps: this.counter.count,
      phase: last?.quality === 'wrong-view' ? 'not-ready' : this.counter.phase,
      depth: this.counter.depth,
      shallowAttempts: this.shallow,
      cancelledReps: this.cancelled,
      kneeAngle:
        this.view === 'front'
          ? { left: s?.kneeL ?? null, right: s?.kneeR ?? null }
          : { left: side === 'left' ? (s?.kneeSide ?? null) : null, right: side === 'right' ? (s?.kneeSide ?? null) : null },
      nearSide: side,
      hipAngle: s?.hipAngle ?? null,
      trunkLean: s?.trunkLean ?? null,
      quality: last?.quality ?? 'none',
      trackedShare: this.frames > 0 ? this.usableFrames / this.frames : 0,
      qualityIssues,
      lastRep: this.reps.at(-1) ?? null,
    }
  }

  finish(now: number = this.lastT): SessionSummary {
    const reps = this.reps
    const trackedShare = this.frames > 0 ? this.usableFrames / this.frames : 0
    const counts: Partial<Record<ObservationId, number>> = {}
    const texts = new Map<ObservationId, string>()
    for (const r of reps) {
      for (const o of r.observations) {
        counts[o.id] = (counts[o.id] ?? 0) + 1
        if (!texts.has(o.id)) texts.set(o.id, o.text)
      }
    }
    const deviations = [...texts.entries()]
      .map(([id, text]) => ({ id, text, reps: counts[id] ?? 0 }))
      .sort((a, b) => b.reps - a.reps)

    const sideReps = reps.map((r) => r.side).filter((x): x is SideRepMetrics => x !== null)
    const frontReps = reps.map((r) => r.front).filter((x): x is FrontRepMetrics => x !== null)
    const nearSide = this.view === 'side' ? (sideReps[0]?.side ?? this.nearSide) : null

    let avgKneeAngle: { left: number | null; right: number | null }
    if (this.view === 'front') {
      avgKneeAngle = { left: meanOf(frontReps.map((r) => r.minKneeAngle.left)), right: meanOf(frontReps.map((r) => r.minKneeAngle.right)) }
    } else {
      const avg = meanOf(sideReps.map((r) => r.minKneeAngle))
      avgKneeAngle = { left: nearSide === 'left' ? avg : null, right: nearSide === 'right' ? avg : null }
    }

    let depthBreakdown: Record<DepthCategory, number> | null = null
    let heelMeasuredReps: number | null = null
    if (this.view === 'side') {
      depthBreakdown = { 'parallel-or-below': 0, 'near-parallel': 0, 'above-parallel': 0 }
      for (const r of sideReps) if (r.depthCategory) depthBreakdown[r.depthCategory] += 1
      heelMeasuredReps = sideReps.filter((r) => r.heelLift !== null).length
    }

    return {
      view: this.view,
      durationMs: Math.max(0, now - this.startT),
      reps: reps.length,
      shallowAttempts: this.shallow,
      cancelledReps: this.cancelled,
      trackedShare,
      avgKneeAngle,
      kneeAngleKind: this.view === 'front' ? 'front-plane' : 'flexion',
      nearSide,
      avgHipAngle: this.view === 'side' ? meanOf(sideReps.map((r) => r.minHipAngle)) : null,
      avgMaxTrunkLean: this.view === 'side' ? meanOf(sideReps.map((r) => r.maxTrunkLean)) : null,
      avgPeakDepth: meanOf(reps.map((r) => r.peakDepth)),
      depthBreakdown,
      heelMeasuredReps,
      deviations,
      limitations: this.limitations(trackedShare, heelMeasuredReps, reps.length),
      suggestions: reps.length > 0 ? suggestExercises(counts) : [],
      repRecords: [...reps],
      model: predictSessionForm(reps, this.view),
    }
  }

  private limitations(trackedShare: number, heelMeasuredReps: number | null, repCount: number): string[] {
    const out: string[] = [
      'Measured with one 2D camera. Joint positions are MediaPipe estimates and can be off by a few centimetres.',
    ]
    if (this.view === 'front') {
      out.push(
        'Front view: knee angles are 2D front-plane angles, not true knee bend, because the thighs point toward the camera. Use Side view for depth and knee flexion.',
        'Front view: trunk lean, hip angles and heel movement are not measured.',
        'Knee inward movement is a 2D proxy (knee position relative to the ankle), not a clinical measurement.',
      )
    } else {
      out.push(
        `Side view: only the side nearest the camera${this.nearSide ? ` (${this.nearSide})` : ''} is measured; the far side is hidden.`,
        'Side view: knee inward movement and left/right symmetry need the Front view.',
        'Trunk lean assumes the camera is level (not tilted).',
      )
      if (repCount > 0 && heelMeasuredReps === 0) out.push('Heel movement was not measured: the heel and toe points were not clear enough.')
      else if (heelMeasuredReps !== null && heelMeasuredReps < repCount) out.push(`Heel movement was measured in ${heelMeasuredReps} of ${repCount} reps; in the others the heel and toe points were not clear enough.`)
    }
    if (trackedShare < 0.8) out.push(`Your full body was tracked in ${Math.round(trackedShare * 100)}% of the session, so some movement may have been missed.`)
    if (this.cancelled > 0) out.push(`${this.cancelled} squat${this.cancelled === 1 ? ' was' : 's were'} not counted because tracking was lost or the movement was too fast or too slow to measure.`)
    if (this.shallow > 0) out.push(`${this.shallow} shallow movement${this.shallow === 1 ? ' was' : 's were'} not deep enough to count as a squat.`)
    return out
  }
}
