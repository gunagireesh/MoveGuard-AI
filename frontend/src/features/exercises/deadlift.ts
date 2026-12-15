import { angleAt, meanOf } from '../squat/geometry'
import { Smoother } from '../squat/filters'
import type { Side } from '../squat/measure'
import { countCodes, Frame, RepMachine, round, signedLean, Sustained, Tracking, type Joint } from './common'
import type { Analyzer, MissCode, ObsCode, RepResult, Result, Snapshot } from './types'

export const DEADLIFT = { top: 160, start: 150, count: 120, minTrunkLean: 35, squattyKnee: 110, leanBack: 12 } as const
const NEED: Joint[] = ['shoulder', 'hip', 'knee', 'ankle']

/**
 * Hip hinge, side view. Counted on the hip angle (shoulder–hip–knee).
 * The 33 landmarks have no points along the spine, so a rounded back cannot be seen and is never reported.
 */
export class DeadliftModule implements Analyzer {
  private side: Side | null = null
  private facing = 0
  private readonly track = new Tracking()
  private readonly hip = new Smoother(80)
  private readonly machine = new RepMachine({ ...DEADLIFT, maxMs: 20000 })
  private readonly sustained = new Sustained(500)
  private readonly reps: RepResult[] = []
  private knee = 180
  private lean = 0
  private curLean: number | null = null
  private cues: ObsCode[] = []
  private misses = 0
  private missCode: MissCode = 'lost'

  push: Analyzer['push'] = (lm, t, w, h) => {
    const f = lm?.length === 33 ? new Frame(lm, w, h) : null
    this.side = f ? f.nearSide(NEED, this.side) : this.side
    const s = this.side
    const ok = f !== null && s !== null && f.sees(s, NEED)
    this.track.note(ok, !f ? 'no_person' : ok ? null : 'body_hidden')
    let angle: number | null = null
    let knee = 180
    const codes = new Set<ObsCode>()
    if (ok) {
      this.facing = f.facing() || this.facing
      const sh = f.at(s, 'shoulder'), hp = f.at(s, 'hip'), kn = f.at(s, 'knee')
      angle = this.hip.push(angleAt(sh, hp, kn), t)
      knee = angleAt(hp, kn, f.at(s, 'ankle')) ?? 180
      this.curLean = this.facing ? signedLean(hp, sh, this.facing) : Math.abs(signedLean(hp, sh, 1))
      if (this.facing && !this.machine.inRep && this.curLean < -DEADLIFT.leanBack) codes.add('lean_back')
      if (this.machine.inRep && knee < DEADLIFT.squattyKnee) codes.add('squatty_hinge')
    } else {
      this.hip.push(null, t)
      this.curLean = null
    }
    this.cues = this.sustained.update(codes, t)
    // Leaning back happens after the rep is complete, so it belongs to the rep that just ended.
    const last = this.reps.at(-1)
    if (last && this.cues.includes('lean_back') && !last.codes.includes('lean_back')) last.codes.push('lean_back')

    const ev = this.machine.push(angle, t)
    if (ev?.type === 'start') {
      this.knee = 180
      this.lean = 0
    }
    if (this.machine.inRep && ok) {
      this.knee = Math.min(this.knee, knee)
      this.lean = Math.max(this.lean, this.curLean ?? 0)
    }
    if (ev?.type === 'miss') this.miss(ev.code)
    if (ev?.type === 'rep') {
      if (this.lean < DEADLIFT.minTrunkLean) return this.miss('hinge_more') // the chest stayed up: a squat, not a hinge
      this.reps.push({
        index: this.reps.length + 1, side: null, durationMs: Math.round(ev.durationMs), depth: round(ev.min, 1), codes: this.knee < DEADLIFT.squattyKnee ? ['squatty_hinge'] : [],
        values: [{ code: 'hip_angle', value: round(ev.min, 1), unit: 'deg' }, { code: 'knee_angle', value: round(this.knee, 1), unit: 'deg' }, { code: 'trunk_lean', value: round(this.lean, 1), unit: 'deg' }],
      })
    }
  }
  private miss(code: MissCode) {
    this.misses += 1
    this.missCode = code
  }
  snapshot(): Snapshot {
    const live: Snapshot['live'] = []
    if (this.hip.current !== null) live.push({ code: 'hip_angle', value: Math.round(this.hip.current), unit: 'deg' })
    if (this.curLean !== null) live.push({ code: 'trunk_lean', value: Math.round(this.curLean), unit: 'deg' })
    return {
      reps: this.reps.length, sideReps: null, holdMs: null, phase: this.machine.phase, quality: this.track.quality, issue: this.track.issue,
      trackedShare: this.track.share, cues: this.cues, miss: this.misses ? { n: this.misses, code: this.missCode } : null, live,
    }
  }
  finish(): Result {
    const metrics: Result['metrics'] = []
    for (const code of ['hip_angle', 'knee_angle', 'trunk_lean']) {
      const v = meanOf(this.reps.map((r) => r.values.find((x) => x.code === code)?.value))
      if (v !== null) metrics.push({ code, value: round(v, 1), unit: 'deg' })
    }
    return { reps: this.reps.length, sideReps: null, holdMs: null, trackedShare: this.track.share, repRecords: this.reps, metrics, observations: countCodes(this.reps), notCounted: this.misses }
  }
}
