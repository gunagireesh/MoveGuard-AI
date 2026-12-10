/**
 * TEST FIXTURES ONLY. Never imported by the app.
 *
 * Builds MediaPipe-shaped landmark arrays from a simple stick-figure model so the
 * analysis code can be tested with known geometry (we know the true angles, so we
 * can check the maths). Real sessions only ever use live MediaPipe landmarks.
 */
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'

export const W = 1280
export const H = 720
const LEG = 300 // pixels, hip to ankle when standing
const SHANK = LEG / 2
const THIGH = LEG / 2
const TORSO = 250
const ANKLE_Y = 680

export interface PoseParams {
  /** 0 = standing, 1 = deep squat. */
  q: number
  view: 'front' | 'side'
  /** Front view: extra inward knee travel at full depth, in pixels, per side. */
  valgusLeft?: number
  valgusRight?: number
  /** Side view: heel rise at full depth in pixels. */
  heelRise?: number
  /** Side view: multiplies the trunk angle (default 1 = up to 40° at full depth). */
  trunkScale?: number
  /** Visibility for every point (default 0.95), and overrides per index. */
  visibility?: number
  visibilityOverride?: Record<number, number>
  /** Pixel offsets per index (e.g. to push feet out of frame). */
  offset?: Record<number, { x: number; y: number }>
  /** Random jitter amplitude in pixels. */
  jitter?: number
  rand?: () => number
}

export const MAX = { thigh: 95, shank: 35, trunk: 40 } // degrees from vertical at q = 1

const rad = (d: number) => (d * Math.PI) / 180

export function angles(q: number) {
  return { thigh: MAX.thigh * q, shank: MAX.shank * q, trunk: MAX.trunk * q }
}

/** Seeded pseudo-random numbers so tests are repeatable. */
export function seeded(seed = 42): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

type P = { x: number; y: number }

export function makePose(p: PoseParams): NormalizedLandmark[] {
  const a = angles(p.q)
  a.trunk *= p.trunkScale ?? 1
  const pts: P[] = Array.from({ length: 33 }, () => ({ x: W / 2, y: H / 2 }))

  if (p.view === 'side') {
    // Person faces image-right; left side nearest the camera.
    const ankle = { x: 600, y: ANKLE_Y }
    const knee = { x: ankle.x + SHANK * Math.sin(rad(a.shank)), y: ankle.y - SHANK * Math.cos(rad(a.shank)) }
    const hip = { x: knee.x - THIGH * Math.sin(rad(a.thigh)), y: knee.y - THIGH * Math.cos(rad(a.thigh)) }
    const shoulder = { x: hip.x + TORSO * Math.sin(rad(a.trunk)), y: hip.y - TORSO * Math.cos(rad(a.trunk)) }
    const rise = (p.heelRise ?? 0) * p.q
    const heel = { x: ankle.x - 25, y: ankle.y + 12 - rise }
    const toe = { x: ankle.x + 70, y: ankle.y + 15 }
    const set = (l: number, r: number, v: P) => {
      pts[l] = { ...v }
      pts[r] = { x: v.x + 6, y: v.y } // far side almost overlaps
    }
    set(11, 12, shoulder)
    set(23, 24, hip)
    set(25, 26, knee)
    set(27, 28, ankle)
    set(29, 30, heel)
    set(31, 32, toe)
    const head = { x: shoulder.x + 20, y: shoulder.y - 60 }
    for (let i = 0; i <= 10; i++) pts[i] = { x: head.x + (i % 3) * 3, y: head.y + (i % 2) * 3 }
    for (let i = 13; i <= 22; i++) pts[i] = { x: shoulder.x + 40, y: shoulder.y + 60 + (i % 4) * 10 }
  } else {
    // Facing the camera: the person's left side appears on image-right.
    const mid = W / 2
    const hipHalf = 55
    const ankleHalf = 75
    const kneeHalf = 68
    const shank = SHANK * Math.cos(rad(a.shank))
    const thigh = THIGH * Math.cos(rad(a.thigh))
    const kneeY = ANKLE_Y - shank
    const hipY = kneeY - thigh
    const shoulderY = hipY - TORSO * Math.cos(rad(a.trunk))
    const vl = (p.valgusLeft ?? 0) * p.q
    const vr = (p.valgusRight ?? 0) * p.q
    pts[23] = { x: mid + hipHalf, y: hipY }
    pts[24] = { x: mid - hipHalf, y: hipY }
    pts[25] = { x: mid + kneeHalf - vl, y: kneeY }
    pts[26] = { x: mid - kneeHalf + vr, y: kneeY }
    pts[27] = { x: mid + ankleHalf, y: ANKLE_Y }
    pts[28] = { x: mid - ankleHalf, y: ANKLE_Y }
    pts[29] = { x: mid + ankleHalf - 5, y: ANKLE_Y + 12 }
    pts[30] = { x: mid - ankleHalf + 5, y: ANKLE_Y + 12 }
    pts[31] = { x: mid + ankleHalf + 10, y: ANKLE_Y + 25 }
    pts[32] = { x: mid - ankleHalf - 10, y: ANKLE_Y + 25 }
    pts[11] = { x: mid + 110, y: shoulderY }
    pts[12] = { x: mid - 110, y: shoulderY }
    for (let i = 0; i <= 10; i++) pts[i] = { x: mid + ((i % 5) - 2) * 10, y: shoulderY - 70 + (i % 2) * 5 }
    for (let i = 13; i <= 22; i++) pts[i] = { x: mid + (i % 2 === 1 ? 130 : -130), y: shoulderY + 80 + (i % 3) * 20 }
  }

  const rand = p.rand ?? Math.random
  const j = p.jitter ?? 0
  return pts.map((pt, i) => {
    const off = p.offset?.[i] ?? { x: 0, y: 0 }
    const x = pt.x + off.x + (j ? (rand() * 2 - 1) * j : 0)
    const y = pt.y + off.y + (j ? (rand() * 2 - 1) * j : 0)
    return { x: x / W, y: y / H, z: 0, visibility: p.visibilityOverride?.[i] ?? p.visibility ?? 0.95 }
  })
}

/** q(t) for a series of squats: stand, lower, hold, rise, stand. Times in ms. */
export function squatSchedule(reps: number, depth = 1, opts: { stand?: number; down?: number; hold?: number; up?: number } = {}) {
  const stand = opts.stand ?? 800
  const down = opts.down ?? 1000
  const hold = opts.hold ?? 300
  const up = opts.up ?? 1000
  const cycle = stand + down + hold + up
  const total = reps * cycle + stand
  const q = (t: number) => {
    const c = t % cycle
    if (t >= reps * cycle || c < stand) return 0
    if (c < stand + down) return depth * (1 - Math.cos(((c - stand) / down) * Math.PI)) / 2
    if (c < stand + down + hold) return depth
    return depth * (1 + Math.cos(((c - stand - down - hold) / up) * Math.PI)) / 2
  }
  return { q, total }
}

export const FRAME_MS = 1000 / 30
