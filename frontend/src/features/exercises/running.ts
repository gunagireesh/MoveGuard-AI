import { distance, inclinationFromVertical, midpoint } from '../squat/geometry'
import { Smoother } from '../squat/filters'
import type { CameraView } from '../pose/landmarks'
import { Frame, mean, round, Shares, stdev, Sustained, Tracking } from './common'
import type { Analyzer, ObsCode, Result, Snapshot } from './types'

export const RUNNING = { crossing: 0.04, minFps: 12, minTracked: 0.7, minSteps: 20, maxVariation: 0.35, leanDeg: 20 } as const

/**
 * Running or marching on the spot, or on a treadmill, in front of a fixed camera.
 * Steps are counted when the higher ankle changes from one foot to the other. Cadence is shown only
 * when the camera was fast enough and the steps were regular. Distance and pace are never estimated.
 */
export class RunningModule implements Analyzer {
  private readonly view: CameraView
  private readonly track = new Tracking()
  private readonly diff = new Smoother(35)
  private readonly sustained = new Sustained(2000)
  private readonly shares = new Shares()
  private sign = 0
  private steps = 0
  private lastStep: number | null = null
  private intervals: number[] = []
  private lastT: number | null = null
  private dts = 0
  private dtn = 0
  private lean: number | null = null
  private cues: ObsCode[] = []

  constructor(view: CameraView) {
    this.view = view
  }
  push: Analyzer['push'] = (lm, t, w, h) => {
    const f = lm?.length === 33 ? new Frame(lm, w, h) : null
    const ok = f !== null && f.seesBoth(['shoulder', 'hip', 'knee', 'ankle'])
    this.track.note(ok, !f ? 'no_person' : ok ? null : 'body_hidden')
    const gap = this.lastT !== null && t - this.lastT >= 500
    if (this.lastT !== null && !gap) {
      this.dts += t - this.lastT
      this.dtn += 1
    }
    this.lastT = t
    this.lean = null
    if (!ok || gap) {
      this.diff.push(null, t)
      this.sign = 0
      this.lastStep = null // the next step after a gap must not look like one long step
      this.cues = this.sustained.update([], t)
      return
    }
    const hip = midpoint(f.at('left', 'hip'), f.at('right', 'hip'))
    const leg = Math.max(1, distance(f.at('left', 'hip'), f.at('left', 'knee')) + distance(f.at('left', 'knee'), f.at('left', 'ankle')))
    const d = this.diff.push((f.at('left', 'ankle').y - f.at('right', 'ankle').y) / leg, t) ?? 0
    const s = d > RUNNING.crossing ? 1 : d < -RUNNING.crossing ? -1 : 0
    if (s !== 0 && s !== this.sign) {
      if (this.sign !== 0) {
        if (this.lastStep !== null && t - this.lastStep < 2000) this.intervals.push(t - this.lastStep)
        this.lastStep = t
        this.steps += 1
      }
      this.sign = s
    }
    const codes: ObsCode[] = []
    if (this.view === 'side') {
      this.lean = inclinationFromVertical(hip, midpoint(f.at('left', 'shoulder'), f.at('right', 'shoulder')))
      if (this.lean > RUNNING.leanDeg) codes.push('run_lean')
    }
    this.shares.add(codes)
    this.cues = this.sustained.update(codes, t)
  }
  /** Steps per minute, or null when it would not be reliable. */
  cadence(recent: number[] = this.intervals): number | null {
    const fps = this.dts ? (1000 * this.dtn) / this.dts : 0
    if (fps < RUNNING.minFps || this.track.share < RUNNING.minTracked || this.steps < RUNNING.minSteps || recent.length < 10) return null
    const m = mean(recent)
    return stdev(recent) / m > RUNNING.maxVariation ? null : Math.round(60000 / m)
  }
  snapshot(t: number): Snapshot {
    const c = this.cadence(this.intervals.slice(-20))
    const moving = this.lastStep !== null && t - this.lastStep < 2000
    const live: Snapshot['live'] = []
    if (c !== null && moving) live.push({ code: 'cadence', value: c, unit: 'spm' })
    if (this.lean !== null) live.push({ code: 'trunk_lean', value: Math.round(this.lean), unit: 'deg' })
    return { reps: 0, sideReps: null, holdMs: null, phase: moving ? 'moving' : 'waiting', quality: this.track.quality, issue: this.track.issue, trackedShare: this.track.share, cues: this.cues, miss: null, live }
  }
  finish(): Result {
    const c = this.cadence()
    const metrics: Result['metrics'] = []
    if (c !== null) metrics.push({ code: 'cadence', value: c, unit: 'spm' }, { code: 'step_variation', value: round((stdev(this.intervals) / mean(this.intervals)) * 100, 1), unit: '%' })
    return { reps: 0, sideReps: null, holdMs: null, trackedShare: this.track.share, repRecords: [], metrics, observations: this.shares.over(0.3).map((code) => ({ code, seen: 1, total: 1 })), notCounted: 0 }
  }
}
