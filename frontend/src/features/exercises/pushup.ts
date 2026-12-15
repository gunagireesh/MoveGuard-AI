import { angleAt, distance, meanOf } from '../squat/geometry'
import { Smoother } from '../squat/filters'
import type { Side } from '../squat/measure'
import { countCodes, Frame, RepMachine, round, Shares, Sustained, Tracking, type Joint } from './common'
import type { Analyzer, MissCode, ObsCode, RepResult, Result, Snapshot } from './types'

export const PUSHUP = { top: 150, start: 140, count: 110, lineDeg: 20, handsForward: 0.35 } as const
const NEED: Joint[] = ['shoulder', 'elbow', 'wrist', 'hip', 'knee']

/** How far the hip is from the straight shoulder–knee line, in degrees. Positive = sagging, negative = lifted. */
export function bodyLine(f: Frame, s: Side): number {
  const a = f.at(s, 'shoulder'), b = f.at(s, 'hip'), c = f.at(s, 'knee')
  const dev = 180 - (angleAt(a, b, c) ?? 180)
  const x = c.x === a.x ? 0.5 : (b.x - a.x) / (c.x - a.x)
  return b.y > a.y + (c.y - a.y) * x ? dev : -dev
}
/** True when the trunk is closer to horizontal than to vertical. */
export function isHorizontal(f: Frame, s: Side): boolean {
  const a = f.at(s, 'shoulder'), b = f.at(s, 'hip')
  return Math.abs(a.x - b.x) > Math.abs(a.y - b.y)
}

/** Push-up, side view, side nearest the camera. Counted on the elbow angle. */
export class PushUpModule implements Analyzer {
  private side: Side | null = null
  private readonly track = new Tracking()
  private readonly elbow = new Smoother(80)
  private readonly machine = new RepMachine(PUSHUP)
  private readonly sustained = new Sustained()
  private readonly reps: RepResult[] = []
  private shares = new Shares()
  private line: number | null = null
  private worst = 0
  private cues: ObsCode[] = []
  private misses = 0
  private missCode: MissCode = 'lost'

  push: Analyzer['push'] = (lm, t, w, h) => {
    const f = lm?.length === 33 ? new Frame(lm, w, h) : null
    this.side = f ? f.nearSide(NEED, this.side) : this.side
    const s = this.side
    const seen = f !== null && s !== null && f.sees(s, NEED)
    const ok = seen && isHorizontal(f, s)
    this.track.note(seen, !f ? 'no_person' : !seen ? 'body_hidden' : ok ? null : 'get_in_position')
    const codes = new Set<ObsCode>()
    let angle: number | null = null
    this.line = null
    if (ok) {
      angle = this.elbow.push(angleAt(f.at(s, 'shoulder'), f.at(s, 'elbow'), f.at(s, 'wrist')), t)
      this.line = bodyLine(f, s)
      if (this.line > PUSHUP.lineDeg) codes.add('body_sag')
      else if (this.line < -PUSHUP.lineDeg) codes.add('hips_high')
      const sh = f.at(s, 'shoulder'), hip = f.at(s, 'hip')
      const ahead = ((f.at(s, 'wrist').x - sh.x) * Math.sign(sh.x - hip.x)) / Math.max(1, distance(sh, hip))
      if (ahead > PUSHUP.handsForward) codes.add('hands_forward')
    } else this.elbow.push(null, t)
    this.cues = this.sustained.update(codes, t)

    const ev = this.machine.push(angle, t)
    if (ev?.type === 'start') {
      this.shares = new Shares()
      this.worst = 0
    }
    if (this.machine.inRep && ok) {
      this.shares.add(codes)
      if (this.line !== null && Math.abs(this.line) > Math.abs(this.worst)) this.worst = this.line
    }
    if (ev?.type === 'miss') {
      this.misses += 1
      this.missCode = ev.code
    }
    if (ev?.type === 'rep') {
      this.reps.push({
        index: this.reps.length + 1, side: null, durationMs: Math.round(ev.durationMs), depth: round(ev.min, 1), codes: this.shares.over(0.4),
        values: [{ code: 'elbow_angle', value: round(ev.min, 1), unit: 'deg' }, { code: 'body_line', value: round(this.worst, 1), unit: 'deg' }],
      })
    }
  }
  snapshot(): Snapshot {
    const live: Snapshot['live'] = []
    if (this.elbow.current !== null) live.push({ code: 'elbow_angle', value: Math.round(this.elbow.current), unit: 'deg' })
    if (this.line !== null) live.push({ code: 'body_line', value: Math.round(this.line), unit: 'deg' })
    return {
      reps: this.reps.length, sideReps: null, holdMs: null, phase: this.machine.phase, quality: this.track.quality, issue: this.track.issue,
      trackedShare: this.track.share, cues: this.cues, miss: this.misses ? { n: this.misses, code: this.missCode } : null, live,
    }
  }
  finish(): Result {
    const avg = meanOf(this.reps.map((r) => r.depth))
    return {
      reps: this.reps.length, sideReps: null, holdMs: null, trackedShare: this.track.share, repRecords: this.reps,
      metrics: avg === null ? [] : [{ code: 'elbow_angle', value: round(avg, 1), unit: 'deg' }], observations: countCodes(this.reps), notCounted: this.misses,
    }
  }
}
