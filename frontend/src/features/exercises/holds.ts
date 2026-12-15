import { angleAt, distance, inclinationFromVertical, midpoint } from '../squat/geometry'
import type { Side } from '../squat/measure'
import { bodyLine, isHorizontal } from './pushup'
import { Frame, HoldTimer, mean, round, Shares, SIDES, stdev, Sustained, Tracking, type Joint } from './common'
import type { Analyzer, ObsCode, Result, Snapshot, YogaPose } from './types'

export const PLANK = { lineDeg: 15, outDeg: 40, supportHeight: 0.25, swayShare: 0.06 } as const

/** What one frame says about a held position. */
interface Reading {
  seen: boolean
  inPosition: boolean
  codes: ObsCode[]
  live: Snapshot['live']
  /** Height of the hip and trunk length in pixels, for steadiness. */
  steady?: { y: number; torso: number }
  side?: Side
}
const HIDDEN: Reading = { seen: false, inPosition: false, codes: [], live: [] }

/** Shared logic for exercises that are held: plank and the yoga poses. */
class HoldModule implements Analyzer {
  private readonly read: (f: Frame) => Reading
  private readonly track = new Tracking()
  private readonly timer: HoldTimer
  private readonly sustained = new Sustained(1000)
  private readonly shares = new Shares()
  private readonly steady: { y: number; torso: number }[] = []
  private readonly bySide = { left: 0, right: 0 }
  private last: Reading = HIDDEN
  private cues: ObsCode[] = []
  private readonly swayLimit: number | null

  constructor(read: (f: Frame) => Reading, settleMs: number, swayLimit: number | null = null) {
    this.read = read
    this.timer = new HoldTimer(settleMs)
    this.swayLimit = swayLimit
  }
  push: Analyzer['push'] = (lm, t, w, h) => {
    const f = lm?.length === 33 ? new Frame(lm, w, h) : null
    const r = f ? this.read(f) : HIDDEN
    this.last = r
    this.track.note(r.seen, !f ? 'no_person' : !r.seen ? 'body_hidden' : r.inPosition ? null : 'get_in_position')
    const before = this.timer.totalMs
    if (this.timer.push(r.inPosition, t)) {
      this.shares.add(r.codes)
      if (r.steady !== undefined) this.steady.push(r.steady)
      if (r.side) this.bySide[r.side] += this.timer.totalMs - before
    }
    this.cues = this.sustained.update(r.inPosition ? r.codes : [], t)
  }
  snapshot(): Snapshot {
    return {
      reps: 0, sideReps: null, holdMs: this.timer.totalMs, phase: this.timer.holding ? 'holding' : 'waiting', quality: this.track.quality, issue: this.track.issue,
      trackedShare: this.track.share, cues: this.cues, miss: null, live: this.last.live,
    }
  }
  finish(): Result {
    const metrics: Result['metrics'] = []
    const codes = this.shares.over(0.25)
    if (this.timer.totalMs > 0) metrics.push({ code: 'best_hold', value: round(this.timer.bestMs / 1000, 1), unit: 's' })
    if (this.steady.length >= 60) {
      const sway = stdev(this.steady.map((s) => s.y)) / mean(this.steady.map((s) => s.torso))
      metrics.push({ code: 'sway', value: round(sway * 100, 1), unit: '%' })
      if (this.swayLimit !== null && sway > this.swayLimit) codes.push('plank_sway')
    }
    for (const s of SIDES) if (this.bySide[s] > 0) metrics.push({ code: `hold_${s}`, value: round(this.bySide[s] / 1000, 1), unit: 's' })
    return {
      reps: 0, sideReps: null, holdMs: Math.round(this.timer.totalMs), trackedShare: this.track.share, repRecords: [], metrics,
      observations: codes.map((code) => ({ code, seen: 1, total: 1 })), notCounted: 0,
    }
  }
}

/** Plank on hands or forearms (or on the knees), side view. */
export function plankModule(): Analyzer {
  let side: Side | null = null
  const need: Joint[] = ['shoulder', 'elbow', 'hip', 'knee']
  return new HoldModule(
    (f) => {
      side = f.nearSide(need, side)
      if (!f.sees(side, need)) return HIDDEN
      const sh = f.at(side, 'shoulder'), hip = f.at(side, 'hip')
      const torso = Math.max(1, distance(sh, hip))
      const line = bodyLine(f, side)
      // Lying flat is not a plank: the shoulder must be clearly above the supporting elbow or hand.
      const support = f.sees(side, ['wrist']) ? Math.max(f.at(side, 'elbow').y, f.at(side, 'wrist').y) : f.at(side, 'elbow').y
      const raised = (support - sh.y) / torso > PLANK.supportHeight
      return {
        seen: true,
        inPosition: isHorizontal(f, side) && raised && Math.abs(line) < PLANK.outDeg,
        codes: line > PLANK.lineDeg ? ['body_sag'] : line < -PLANK.lineDeg ? ['hips_high'] : [],
        live: [{ code: 'body_line', value: Math.round(line), unit: 'deg' }],
        steady: { y: hip.y, torso },
      }
    },
    500,
    PLANK.swayShare,
  )
}

const kneeOf = (f: Frame, s: Side) => angleAt(f.at(s, 'hip'), f.at(s, 'knee'), f.at(s, 'ankle')) ?? 180
const tilt = (f: Frame, j: Joint) => {
  const a = f.at('left', j), b = f.at('right', j)
  return (Math.atan2(Math.abs(a.y - b.y), Math.abs(a.x - b.x)) * 180) / Math.PI
}
const frontLean = (f: Frame) => inclinationFromVertical(midpoint(f.at('left', 'hip'), f.at('right', 'hip')), midpoint(f.at('left', 'shoulder'), f.at('right', 'shoulder')))
const legLen = (f: Frame, s: Side) => Math.max(1, distance(f.at(s, 'hip'), f.at(s, 'knee')) + distance(f.at(s, 'knee'), f.at(s, 'ankle')))
const deg = (code: string, v: number) => ({ code, value: Math.round(v), unit: 'deg' as const })

/**
 * Rules per yoga pose. The user chooses the pose and the app checks that one pose.
 * It does not recognise poses by itself, and alignment is only what a flat picture shows.
 */
const YOGA: Record<YogaPose, (f: Frame, near: { v: Side | null }) => Reading> = {
  mountain: (f) => {
    if (!f.seesBoth(['shoulder', 'hip', 'knee', 'ankle'])) return HIDDEN
    const lean = frontLean(f)
    const hipW = Math.max(1, distance(f.at('left', 'hip'), f.at('right', 'hip')))
    const feet = Math.abs(f.at('left', 'ankle').x - f.at('right', 'ankle').x) / hipW
    const codes: ObsCode[] = []
    if (lean > 6) codes.push('stand_tall')
    if (tilt(f, 'shoulder') > 6) codes.push('level_shoulders')
    return { seen: true, inPosition: SIDES.every((s) => kneeOf(f, s) > 160) && lean < 20 && feet < 2, codes, live: [deg('trunk_lean', lean)] }
  },
  tree: (f) => {
    if (!f.seesBoth(['shoulder', 'hip', 'knee', 'ankle'])) return HIDDEN
    const stand: Side = f.at('left', 'ankle').y > f.at('right', 'ankle').y ? 'left' : 'right'
    const lift: Side = stand === 'left' ? 'right' : 'left'
    const leg = legLen(f, stand)
    const raised = (f.at(stand, 'ankle').y - f.at(lift, 'ankle').y) / leg
    const knee = kneeOf(f, stand)
    const lean = frontLean(f)
    const codes: ObsCode[] = []
    if (Math.abs(f.at(lift, 'ankle').y - f.at(stand, 'knee').y) / leg < 0.08) codes.push('foot_off_knee')
    if (knee < 165) codes.push('straight_leg')
    if (tilt(f, 'hip') > 12) codes.push('hips_level')
    if (lean > 10) codes.push('stand_tall')
    return { seen: true, inPosition: raised > 0.12 && knee > 145 && lean < 30, codes, side: stand, live: [deg('knee_angle', knee), deg('trunk_lean', lean)] }
  },
  warrior2: (f) => {
    if (!f.seesBoth(['shoulder', 'wrist', 'hip', 'knee', 'ankle'])) return HIDDEN
    const k = { left: kneeOf(f, 'left'), right: kneeOf(f, 'right') }
    const front: Side = k.left < k.right ? 'left' : 'right'
    const back: Side = front === 'left' ? 'right' : 'left'
    const stance = Math.abs(f.at('left', 'ankle').x - f.at('right', 'ankle').x) / Math.max(legLen(f, 'left'), legLen(f, 'right'))
    const torso = Math.max(1, distance(f.at('left', 'shoulder'), f.at('left', 'hip')))
    const lean = frontLean(f)
    const codes: ObsCode[] = []
    if (k[front] > 130) codes.push('bend_front_knee')
    if (k[back] < 155) codes.push('straight_leg')
    if (SIDES.some((s) => Math.abs(f.at(s, 'wrist').y - f.at(s, 'shoulder').y) / torso > 0.25)) codes.push('arms_level')
    if (lean > 12) codes.push('stand_tall')
    return { seen: true, inPosition: stance > 0.8 && k[front] < 155, codes, side: front, live: [deg('knee_angle', k[front])] }
  },
  chair: (f, near) => {
    const need: Joint[] = ['shoulder', 'elbow', 'hip', 'knee', 'ankle']
    const s = (near.v = f.nearSide(need, near.v))
    if (!f.sees(s, need)) return HIDDEN
    const knee = kneeOf(f, s)
    const lean = inclinationFromVertical(f.at(s, 'hip'), f.at(s, 'shoulder'))
    const codes: ObsCode[] = []
    if (knee > 135) codes.push('bend_knees')
    if (lean > 45) codes.push('trunk_forward')
    if (f.at(s, 'elbow').y > f.at(s, 'shoulder').y) codes.push('raise_arms')
    return { seen: true, inPosition: knee < 150 && lean < 65, codes, live: [deg('knee_angle', knee), deg('trunk_lean', lean)] }
  },
  downdog: (f, near) => {
    const need: Joint[] = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']
    const s = (near.v = f.nearSide(need, near.v))
    if (!f.sees(s, need)) return HIDDEN
    const sh = f.at(s, 'shoulder'), hip = f.at(s, 'hip')
    const hipAngle = angleAt(sh, hip, f.at(s, 'knee')) ?? 180
    const codes: ObsCode[] = []
    if (hipAngle > 110) codes.push('lift_hips')
    if ((angleAt(sh, f.at(s, 'elbow'), f.at(s, 'wrist')) ?? 180) < 155) codes.push('straight_arms')
    const up = (sh.y - hip.y) / Math.max(1, distance(sh, hip))
    return { seen: true, inPosition: up > 0.35 && f.at(s, 'wrist').y > sh.y && f.at(s, 'ankle').y > hip.y, codes, live: [deg('hip_angle', hipAngle)] }
  },
}

/** The view that can measure each pose. */
export const YOGA_VIEW: Record<YogaPose, 'front' | 'side'> = { mountain: 'front', tree: 'front', warrior2: 'front', chair: 'side', downdog: 'side' }

export function yogaModule(pose: YogaPose): Analyzer {
  const near: { v: Side | null } = { v: null }
  return new HoldModule((f) => YOGA[pose](f, near), 1000)
}
