import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { isVisible, LM } from '../pose/landmarks'
import { toPixels, type Point } from '../squat/geometry'
import type { Side } from '../squat/measure'
import type { IssueCode, MissCode, ObsCode, Phase, Quality, RepResult } from './types'

export const SIDES = ['left', 'right'] as const
export const JOINTS = {
  left: { ear: LM.leftEar, shoulder: LM.leftShoulder, elbow: LM.leftElbow, wrist: LM.leftWrist, hip: LM.leftHip, knee: LM.leftKnee, ankle: LM.leftAnkle, heel: LM.leftHeel, toe: LM.leftFoot },
  right: { ear: LM.rightEar, shoulder: LM.rightShoulder, elbow: LM.rightElbow, wrist: LM.rightWrist, hip: LM.rightHip, knee: LM.rightKnee, ankle: LM.rightAnkle, heel: LM.rightHeel, toe: LM.rightFoot },
} as const
export type Joint = keyof (typeof JOINTS)['left']

/** One frame's landmarks in pixels. */
export class Frame {
  readonly lm: NormalizedLandmark[]
  private readonly w: number
  private readonly h: number
  constructor(lm: NormalizedLandmark[], w: number, h: number) {
    this.lm = lm
    this.w = w
    this.h = h
  }
  at(s: Side, j: Joint): Point {
    return toPixels(this.lm[JOINTS[s][j]], this.w, this.h)
  }
  sees(s: Side, joints: Joint[]): boolean {
    return joints.every((j) => isVisible(this.lm[JOINTS[s][j]]))
  }
  seesBoth(joints: Joint[]): boolean {
    return SIDES.every((s) => this.sees(s, joints))
  }
  /** The side MediaPipe sees best. Keeps `prefer` unless the other side is clearly better. */
  nearSide(joints: Joint[], prefer: Side | null): Side {
    const score = (s: Side) => joints.reduce((n, j) => n + (this.lm[JOINTS[s][j]]?.visibility ?? 0), 0)
    const d = score('left') - score('right')
    if (prefer && Math.abs(d) < 0.4) return prefer
    return d >= 0 ? 'left' : 'right'
  }
  /** +1 when the person faces image-right, −1 for image-left, 0 when the feet are not clear. */
  facing(): number {
    let d = 0
    for (const s of SIDES) if (this.sees(s, ['heel', 'toe'])) d += this.at(s, 'toe').x - this.at(s, 'heel').x
    return Math.sign(Math.round(d))
  }
}

/** Signed trunk angle from vertical: positive = leaning toward `facing`. */
export function signedLean(hip: Point, shoulder: Point, facing: number): number {
  return (Math.atan2((shoulder.x - hip.x) * facing, hip.y - shoulder.y) * 180) / Math.PI
}

/** Counts frames and keeps the reason why tracking is not usable. */
export class Tracking {
  frames = 0
  usable = 0
  quality: Quality = 'none'
  issue: IssueCode | null = null
  /** `ok` = this frame could be measured. A visible person who is not in position still counts as tracked. */
  note(ok: boolean, issue: IssueCode | null) {
    this.frames += 1
    if (ok) this.usable += 1
    this.issue = issue
    this.quality = ok ? 'good' : issue === 'no_person' ? 'none' : issue === 'wrong_view' ? 'wrong-view' : 'partial'
  }
  get share() {
    return this.frames ? this.usable / this.frames : 0
  }
}

export type RepEvent = { type: 'start' } | { type: 'rep'; durationMs: number; min: number } | { type: 'miss'; code: MissCode } | null

/**
 * Counts repetitions of one joint angle: straight, bent, straight again.
 * A rep counts only when the whole movement was tracked. A tracking gap cancels it instead of guessing.
 */
export class RepMachine {
  private readonly o: { top: number; start: number; count: number; minMs: number; maxMs: number; gapMs: number }
  private armed = false
  private startT: number | null = null
  private lastT: number | null = null
  private last = 0
  min = 180

  constructor(o: { top: number; start: number; count: number; minMs?: number; maxMs?: number; gapMs?: number }) {
    this.o = { minMs: 500, maxMs: 15000, gapMs: 700, ...o }
  }
  get inRep() {
    return this.startT !== null
  }
  get phase(): Phase {
    if (this.startT === null) return this.armed ? 'ready' : 'waiting'
    return this.last > this.min + 10 ? 'rising' : 'lowering'
  }
  push(v: number | null, t: number): RepEvent {
    if (this.lastT !== null && t - this.lastT > this.o.gapMs) {
      const was = this.inRep
      this.armed = v !== null && v >= this.o.top
      this.startT = null
      this.lastT = v === null ? null : t
      if (was) return { type: 'miss', code: 'lost' }
    }
    if (v === null) return null
    this.lastT = t
    this.last = v
    if (this.startT === null) {
      if (v >= this.o.top) this.armed = true
      else if (this.armed && v < this.o.start) {
        this.startT = t
        this.min = v
        return { type: 'start' }
      }
      return null
    }
    this.min = Math.min(this.min, v)
    if (v < this.o.top) return null
    const durationMs = t - this.startT
    this.startT = null
    if (this.min > this.o.count) return { type: 'miss', code: 'too_shallow' }
    if (durationMs < this.o.minMs || durationMs > this.o.maxMs) return { type: 'miss', code: 'lost' }
    return { type: 'rep', durationMs, min: this.min }
  }
}

/** Shows a correction only after it has lasted a moment, so one noisy frame never triggers advice. */
export class Sustained {
  private readonly since = new Map<ObsCode, number>()
  private readonly ms: number
  constructor(ms = 700) {
    this.ms = ms
  }
  update(now: Iterable<ObsCode>, t: number): ObsCode[] {
    const set = new Set(now)
    for (const c of [...this.since.keys()]) if (!set.has(c)) this.since.delete(c)
    for (const c of set) if (!this.since.has(c)) this.since.set(c, t)
    return [...this.since].filter(([, s]) => t - s >= this.ms).map(([c]) => c)
  }
}

/** Share of a rep's (or hold's) frames in which something was seen. */
export class Shares {
  private n = 0
  private readonly c = new Map<ObsCode, number>()
  add(codes: Iterable<ObsCode>) {
    this.n += 1
    for (const k of codes) this.c.set(k, (this.c.get(k) ?? 0) + 1)
  }
  over(min: number): ObsCode[] {
    return this.n ? [...this.c].filter(([, v]) => v / this.n >= min).map(([k]) => k) : []
  }
}

/** Time spent in position. Long gaps between frames never add time. */
export class HoldTimer {
  totalMs = 0
  bestMs = 0
  private runMs = 0
  private lastT: number | null = null
  private enterT: number | null = null
  private readonly settleMs: number
  constructor(settleMs = 500) {
    this.settleMs = settleMs
  }
  get holding() {
    return this.runMs > 0
  }
  push(inPosition: boolean, t: number): boolean {
    const dt = this.lastT === null ? 0 : t - this.lastT
    this.lastT = t
    if (!inPosition || dt > 500) {
      this.enterT = inPosition ? t : null
      this.runMs = 0
      return false
    }
    this.enterT ??= t
    if (t - this.enterT < this.settleMs) return false
    this.runMs += dt
    this.totalMs += dt
    this.bestMs = Math.max(this.bestMs, this.runMs)
    return true
  }
}

export function countCodes(reps: RepResult[]): { code: ObsCode; seen: number; total: number }[] {
  const m = new Map<ObsCode, number>()
  for (const r of reps) for (const c of r.codes) m.set(c, (m.get(c) ?? 0) + 1)
  return [...m].map(([code, seen]) => ({ code, seen, total: reps.length })).sort((a, b) => b.seen - a.seen)
}

export const round = (v: number, d = 0) => Math.round(v * 10 ** d) / 10 ** d
export const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0)
export const stdev = (v: number[]) => {
  const m = mean(v)
  return v.length ? Math.sqrt(mean(v.map((x) => (x - m) ** 2))) : 0
}
