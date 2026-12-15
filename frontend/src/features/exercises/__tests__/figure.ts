/** TEST ONLY: stick figures with known geometry. Never imported by the app. */
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { JOINTS, type Joint } from '../common'
import type { Analyzer } from '../types'

export const W = 1280
export const H = 720
export const DT = 1000 / 30
export type P = [number, number]
export type Half = Partial<Record<Joint, P>>
const rad = (d: number) => (d * Math.PI) / 180
/** Point at distance `len` from `p`; angle 0 = up, 90 = image-right. */
export const go = (p: P, deg: number, len: number): P => [p[0] + Math.sin(rad(deg)) * len, p[1] - Math.cos(rad(deg)) * len]

export function figure(left: Half, right: Half): NormalizedLandmark[] {
  const pts = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }))
  for (const [s, half] of [['left', left], ['right', right]] as const)
    for (const [j, p] of Object.entries(half)) Object.assign(pts[JOINTS[s][j as Joint]], { x: p[0] / W, y: p[1] / H })
  return pts
}
/** Near side = left; the far side almost overlaps and is seen less clearly. */
export function sideFigure(h: Half, hide: number[] = []) {
  const far = Object.fromEntries(Object.entries(h).map(([k, p]) => [k, [p[0] + 5, p[1]]])) as Half
  const f = figure(h, far)
  for (const j of Object.values(JOINTS.right)) f[j].visibility = 0.6
  for (const i of hide) f[i].visibility = 0.1
  return f
}
/** 0 to 1 to 0, `n` times, with a pause at 0 between. */
export const waves = (n: number, moveMs = 1800, restMs = 500) => ({
  total: n * (moveMs + restMs) + restMs,
  q: (t: number) => {
    const c = t % (moveMs + restMs)
    return t >= n * (moveMs + restMs) || c < restMs ? 0 : (1 - Math.cos(((c - restMs) / moveMs) * 2 * Math.PI)) / 2
  },
})
export function run(a: Analyzer, total: number, at: (t: number) => NormalizedLandmark[] | undefined, dt = DT, t0 = 0) {
  for (let t = 0; t <= total; t += dt) a.push(at(t), t0 + t, W, H)
}

/** Push-up / plank shape. `bend` = elbow angle, `sag` = hip offset in pixels (down is positive). */
export function plankFigure(bend: number, sag = 0, hands = 0): Half {
  const half = 90 * Math.sin(rad(bend / 2))
  const shoulder: P = [800, 600 - 2 * half]
  const wrist: P = [800 + hands, 600]
  const elbow: P = [(wrist[0] + shoulder[0]) / 2 - 90 * Math.cos(rad(bend / 2)), 600 - half]
  const ankle: P = [300, 590]
  const on = (k: number): P => [ankle[0] + (shoulder[0] - ankle[0]) * k, ankle[1] + (shoulder[1] - ankle[1]) * k]
  const hip = on(0.58)
  return { shoulder, elbow, wrist, hip: [hip[0], hip[1] + sag], knee: on(0.3), ankle, heel: [290, 590], toe: [310, 600] }
}
/** Standing hinge facing image-right. */
export function hingeFigure(trunk: number, kneeBend: number): Half {
  const ankle: P = [600, 650]
  const knee = go(ankle, kneeBend * 0.4, 150)
  const hip = go(knee, -kneeBend * 0.6, 150)
  const shoulder = go(hip, trunk, 200)
  return { ankle, knee, hip, shoulder, elbow: [shoulder[0], shoulder[1] + 80], wrist: [shoulder[0], shoulder[1] + 160], heel: [580, 665], toe: [670, 665] }
}
/** Lunge facing image-right. q 0 = standing, 1 = deep. `front` leg steps forward. */
export function lungeFigure(q: number, front: 'left' | 'right', o: { step?: number; lean?: number; deep?: number } = {}) {
  const step = (o.step ?? 260) * Math.min(1, q * 2)
  const a1: P = [600 + step / 2, 650]
  const a2: P = [600 - step / 2, 650]
  const k1 = go(a1, 0, 150)
  const hip = go(k1, -(o.deep ?? 90) * q, 150) // front knee angle = 180 - deep * q, shin upright
  const mid: P = [(hip[0] + a2[0]) / 2 + 10, (hip[1] + a2[1]) / 2 + 50 * q]
  const shoulder = go(hip, (o.lean ?? 5) * q, 200)
  const leg = (knee: P, ankle: P): Half => ({ shoulder, hip, knee, ankle, heel: [ankle[0] - 20, 665], toe: [ankle[0] + 60, 665] })
  const f = leg(k1, a1), b = leg(mid, a2)
  return front === 'left' ? figure(f, b) : figure(b, f)
}
