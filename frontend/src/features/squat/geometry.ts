/**
 * 2D geometry used by the squat analysis.
 *
 * MediaPipe gives normalised coordinates (0–1 across the width and the height).
 * Width and height have different pixel sizes, so every point is first converted
 * to pixels; otherwise angles would be distorted by the frame's aspect ratio.
 * Image y grows downwards.
 */

export interface Point {
  x: number
  y: number
}

/** Normalised landmark -> pixel point. */
export function toPixels(lm: { x: number; y: number }, width: number, height: number): Point {
  return { x: lm.x * width, y: lm.y * height }
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

/**
 * Angle at vertex B formed by the segments B→A and B→C, in degrees (0–180).
 *
 *   θ = arccos( (BA · BC) / (|BA| · |BC|) )
 *
 * Knee angle = angle(hip, knee, ankle): 180° is a straight leg, smaller is more bent.
 * Hip angle  = angle(shoulder, hip, knee): 180° is upright, smaller is more folded.
 * Returns null when a segment has (almost) zero length.
 */
export function angleAt(a: Point, b: Point, c: Point): number | null {
  const v1x = a.x - b.x
  const v1y = a.y - b.y
  const v2x = c.x - b.x
  const v2y = c.y - b.y
  const n1 = Math.hypot(v1x, v1y)
  const n2 = Math.hypot(v2x, v2y)
  if (n1 < 1e-6 || n2 < 1e-6) return null
  const cos = (v1x * v2x + v1y * v2y) / (n1 * n2)
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI
}

/**
 * Angle of the segment lower→upper away from straight up, in degrees (0 = vertical).
 *
 *   lean = atan2( |upper.x − lower.x| , lower.y − upper.y )
 *
 * Trunk lean = inclinationFromVertical(hip, shoulder). Assumes the camera is level.
 */
export function inclinationFromVertical(lower: Point, upper: Point): number {
  const dx = Math.abs(upper.x - lower.x)
  const dy = lower.y - upper.y // positive when upper is above lower
  return (Math.atan2(dx, dy) * 180) / Math.PI
}

/** Mean of the numbers that are not null; null when there are none. */
export function meanOf(values: (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
  return v.length === 0 ? null : v.reduce((s, x) => s + x, 0) / v.length
}
