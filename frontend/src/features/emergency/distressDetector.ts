import type { NormalizedLandmark } from '@mediapipe/tasks-vision'

/**
 * EXPERIMENTAL, UNVALIDATED "possible fall-like event" heuristic.
 *
 * It only asks the user a question (the safety check-in); it never contacts anyone by itself.
 * It has not been tested on real falls (no fall data exists in this project), so it must not be
 * described as fall detection, and it cannot tell whether someone is hurt.
 *
 * Signals used (all from MediaPipe landmarks the app already computes):
 *  1. A stable upright torso was seen recently (shoulders above hips, torso within 30° of vertical).
 *  2. The torso then became near-horizontal (≥ 60° from vertical) within 2 s: a sudden change.
 *  3. It stayed near-horizontal (≥ 55°) AND nearly still for 3 s: unusual inactivity.
 * Lost tracking is never treated as a fall: frames without clear shoulders and hips are ignored,
 * and if tracking is missing for more than 2 s during a candidate, the candidate is dropped.
 */

export const DISTRESS_THRESHOLDS = {
  minVisibility: 0.6,
  uprightMaxDeg: 30,
  horizontalMinDeg: 60,
  stayHorizontalMinDeg: 55,
  /** The change from upright to horizontal must happen within this time. */
  suddenWithinMs: 2000,
  /** Then the person must stay horizontal and still for this long. */
  stillForMs: 3000,
  /** "Still": hip centre moves less than this share of torso length over the still window. */
  stillMaxMove: 0.25,
  /** Candidate dropped if tracking is missing this long. */
  maxGapMs: 2000,
  /** After an alert, wait for upright again (or this long) before another. */
  cooldownMs: 30000,
} as const

export interface DistressEvent {
  type: 'possible-fall-inactivity'
  t: number
  torsoAngleDeg: number
  detail: string
}

const L_SH = 11
const R_SH = 12
const L_HIP = 23
const R_HIP = 24

export interface TorsoReading {
  angleDeg: number
  hipX: number
  hipY: number
  torsoLen: number
}

/** Torso angle from vertical in image pixels (0 = upright, 90 = horizontal). Null if not clearly visible. */
export function torsoReading(lm: NormalizedLandmark[] | undefined, width: number, height: number, minVis: number = DISTRESS_THRESHOLDS.minVisibility): TorsoReading | null {
  if (!lm || lm.length < 25) return null
  const pts = [lm[L_SH], lm[R_SH], lm[L_HIP], lm[R_HIP]]
  if (pts.some((p) => !p || (p.visibility ?? 0) < minVis)) return null
  const sx = ((pts[0].x + pts[1].x) / 2) * width
  const sy = ((pts[0].y + pts[1].y) / 2) * height
  const hx = ((pts[2].x + pts[3].x) / 2) * width
  const hy = ((pts[2].y + pts[3].y) / 2) * height
  const dx = sx - hx
  const dy = sy - hy
  const len = Math.hypot(dx, dy)
  if (len < 1) return null
  // Angle between the hip->shoulder vector and straight up (image y grows downward).
  const angleDeg = (Math.acos(Math.max(-1, Math.min(1, -dy / len))) * 180) / Math.PI
  return { angleDeg, hipX: hx, hipY: hy, torsoLen: len }
}

export class DistressDetector {
  private lastUprightT: number | null = null
  private candidate: { t0: number; horizontalSince: number; points: { t: number; x: number; y: number; len: number }[] } | null = null
  private lastSeenT: number | null = null
  private cooldownUntil = 0
  private armed = true

  reset() {
    this.lastUprightT = null
    this.candidate = null
    this.lastSeenT = null
    this.cooldownUntil = 0
    this.armed = true
  }

  /** Feed one frame. Returns an event when a possible fall-like event with inactivity is seen. */
  push(lm: NormalizedLandmark[] | undefined, t: number, width: number, height: number): DistressEvent | null {
    const T = DISTRESS_THRESHOLDS
    const r = torsoReading(lm, width, height)
    if (!r) {
      if (this.candidate && this.lastSeenT !== null && t - this.lastSeenT > T.maxGapMs) this.candidate = null
      return null
    }
    this.lastSeenT = t

    if (r.angleDeg <= T.uprightMaxDeg) {
      this.lastUprightT = t
      this.candidate = null
      this.armed = true // re-arm once the person is upright again
      return null
    }

    if (!this.candidate) {
      const sudden = this.lastUprightT !== null && t - this.lastUprightT <= T.suddenWithinMs
      if (r.angleDeg >= T.horizontalMinDeg && sudden && this.armed && t >= this.cooldownUntil) {
        this.candidate = { t0: t, horizontalSince: t, points: [{ t, x: r.hipX, y: r.hipY, len: r.torsoLen }] }
      }
      return null
    }

    if (r.angleDeg < T.stayHorizontalMinDeg) {
      this.candidate = null // got up or moved back toward upright
      return null
    }

    const c = this.candidate
    c.points.push({ t, x: r.hipX, y: r.hipY, len: r.torsoLen })
    c.points = c.points.filter((p) => t - p.t <= T.stillForMs + 250)
    if (t - c.horizontalSince < T.stillForMs) return null

    const len = Math.max(...c.points.map((p) => p.len))
    const xs = c.points.map((p) => p.x)
    const ys = c.points.map((p) => p.y)
    const move = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / len
    if (move > T.stillMaxMove) {
      // still moving (e.g. a floor exercise): keep watching, restart the stillness window
      c.horizontalSince = t
      c.points = [{ t, x: r.hipX, y: r.hipY, len: r.torsoLen }]
      return null
    }

    this.candidate = null
    this.armed = false
    this.cooldownUntil = t + T.cooldownMs
    return {
      type: 'possible-fall-inactivity',
      t,
      torsoAngleDeg: Math.round(r.angleDeg),
      detail: `Your body changed quickly from upright to a lying position (about ${Math.round(r.angleDeg)}° from upright) and stayed still for ${T.stillForMs / 1000} seconds.`,
    }
  }
}
