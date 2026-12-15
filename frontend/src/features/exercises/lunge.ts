import { angleAt, distance, meanOf } from '../squat/geometry'
import { Smoother } from '../squat/filters'
import type { Side } from '../squat/measure'
import { countCodes, Frame, RepMachine, round, signedLean, Tracking } from './common'
import type { Analyzer, MissCode, ObsCode, RepResult, Result, Snapshot } from './types'

export const LUNGE = { top: 160, start: 150, count: 115, minStep: 0.35, trunkLean: 30, swayDeg: 25, kneePastToes: 0.08, sideDiffDeg: 15 } as const

/** Forward or reverse lunge, side view. Both legs must be visible. Reps are counted for the leg in front. */
export class LungeModule implements Analyzer {
  private facing = 0
  private readonly track = new Tracking()
  private readonly knees = { left: new Smoother(80), right: new Smoother(80) }
  private readonly machine = new RepMachine(LUNGE)
  private readonly reps: RepResult[] = []
  private bottom = { angle: 181, step: 0, front: 'left' as Side, pastToes: 0 }
  private leanMin = 0
  private leanMax = 0
  private misses = 0
  private missCode: MissCode = 'lost'

  push: Analyzer['push'] = (lm, t, w, h) => {
    const f = lm?.length === 33 ? new Frame(lm, w, h) : null
    const ok = f !== null && f.seesBoth(['shoulder', 'hip', 'knee', 'ankle'])
    this.track.note(ok, !f ? 'no_person' : ok ? null : 'body_hidden')
    let angle: number | null = null
    let info: { angle: number; step: number; front: Side; pastToes: number; lean: number } | null = null
    if (ok) {
      this.facing = f.facing() || this.facing
      const dir = this.facing || 1
      const front: Side = (f.at('left', 'ankle').x - f.at('right', 'ankle').x) * dir >= 0 ? 'left' : 'right'
      const leg = (s: Side) => distance(f.at(s, 'hip'), f.at(s, 'knee')) + distance(f.at(s, 'knee'), f.at(s, 'ankle'))
      const legLen = Math.max(1, leg('left'), leg('right'))
      const k = (s: Side) => this.knees[s].push(angleAt(f.at(s, 'hip'), f.at(s, 'knee'), f.at(s, 'ankle')), t) ?? 180
      const both = { left: k('left'), right: k('right') }
      angle = Math.min(both.left, both.right)
      const toe = f.sees(front, ['toe']) ? f.at(front, 'toe') : null
      info = {
        angle: both[front], front,
        step: Math.abs(f.at('left', 'ankle').x - f.at('right', 'ankle').x) / legLen,
        pastToes: toe && this.facing ? ((f.at(front, 'knee').x - toe.x) * dir) / legLen : 0,
        lean: signedLean(f.at(front, 'hip'), f.at(front, 'shoulder'), dir),
      }
    } else {
      this.knees.left.push(null, t)
      this.knees.right.push(null, t)
    }

    const ev = this.machine.push(angle, t)
    if (ev?.type === 'start') {
      this.bottom = { angle: 181, step: 0, front: 'left', pastToes: 0 }
      this.leanMin = this.leanMax = info?.lean ?? 0
    }
    if (this.machine.inRep && info) {
      if (info.angle < this.bottom.angle) this.bottom = info
      this.leanMin = Math.min(this.leanMin, info.lean)
      this.leanMax = Math.max(this.leanMax, info.lean)
    }
    if (ev?.type === 'miss') this.miss(ev.code)
    if (ev?.type === 'rep') {
      const b = this.bottom
      if (b.step < LUNGE.minStep) return this.miss('step_longer')
      if (b.angle > LUNGE.count) return this.miss('too_shallow')
      const codes: ObsCode[] = []
      if (this.leanMax > LUNGE.trunkLean) codes.push('trunk_forward')
      if (this.leanMax - this.leanMin > LUNGE.swayDeg) codes.push('torso_sway')
      if (b.pastToes > LUNGE.kneePastToes) codes.push('knee_past_toes')
      this.reps.push({
        index: this.reps.length + 1, side: b.front, durationMs: Math.round(ev.durationMs), depth: round(b.angle, 1), codes,
        values: [{ code: 'knee_angle', value: round(b.angle, 1), unit: 'deg' }, { code: 'trunk_lean', value: round(this.leanMax, 1), unit: 'deg' }],
      })
    }
  }
  private miss(code: MissCode) {
    this.misses += 1
    this.missCode = code
  }
  private perSide() {
    return { left: this.reps.filter((r) => r.side === 'left').length, right: this.reps.filter((r) => r.side === 'right').length }
  }
  snapshot(): Snapshot {
    const a = Math.min(this.knees.left.current ?? 180, this.knees.right.current ?? 180)
    return {
      reps: this.reps.length, sideReps: this.perSide(), holdMs: null, phase: this.machine.phase, quality: this.track.quality, issue: this.track.issue,
      trackedShare: this.track.share, cues: this.reps.at(-1)?.codes ?? [], miss: this.misses ? { n: this.misses, code: this.missCode } : null,
      live: this.track.issue ? [] : [{ code: 'knee_angle', value: Math.round(a), unit: 'deg' }],
    }
  }
  finish(): Result {
    const sideReps = this.perSide()
    const avg = (s: Side) => meanOf(this.reps.filter((r) => r.side === s).map((r) => r.depth))
    const l = avg('left'), r = avg('right')
    const metrics: Result['metrics'] = []
    if (l !== null) metrics.push({ code: 'knee_left', value: round(l, 1), unit: 'deg' })
    if (r !== null) metrics.push({ code: 'knee_right', value: round(r, 1), unit: 'deg' })
    const observations = countCodes(this.reps)
    if (l !== null && r !== null && sideReps.left >= 3 && sideReps.right >= 3 && Math.abs(l - r) > LUNGE.sideDiffDeg) observations.push({ code: 'side_difference', seen: this.reps.length, total: this.reps.length })
    return { reps: this.reps.length, sideReps, holdMs: null, trackedShare: this.track.share, repRecords: this.reps, metrics, observations, notCounted: this.misses }
  }
}
