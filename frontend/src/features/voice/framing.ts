import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { checkBody, isVisible, type CameraView } from '../pose/landmarks'

/**
 * Camera-position guidance for squats, from the body check and the landmark positions.
 * It speaks only after the same advice has held for a moment, and never for an unreliable frame.
 */
export type Advice = 'far' | 'close' | 'left' | 'right' | 'visible' | 'good' | 'track'

export const FRAMING = {
  /** Advice must hold this long before it is spoken. */
  persistMs: 1500,
  /** Nobody (or too few points) for this long, after someone was seen, means tracking was lost. */
  trackLostMs: 4000,
  /** Visible landmarks needed to count as a person. */
  minPersonPoints: 6,
  /** Height of the body in the picture, as a share of the frame. */
  smallBelow: 0.45,
  largeAbove: 0.92,
  /** Horizontal off-centre share of the frame that counts as off-centre. */
  sideBand: 0.18,
} as const

export interface FrameInput {
  landmarks: NormalizedLandmark[] | undefined
  view: CameraView
  /** True when the picture is mirrored (selfie view). */
  mirrored: boolean
  /** Milliseconds, from the same clock as the frames. */
  t: number
}

/**
 * Turns a direction on the picture into a direction for the person.
 * Mirrored picture: the person's right side is on the right of the picture, so the directions match.
 * Raw camera: the picture is flipped against the person, so they are swapped.
 */
export function userDirection(pictureDir: 'left' | 'right', mirrored: boolean): 'left' | 'right' {
  if (mirrored) return pictureDir
  return pictureDir === 'left' ? 'right' : 'left'
}

/** Height and horizontal centre of the visible points, in picture fractions. */
export function extent(landmarks: NormalizedLandmark[]): { height: number; cx: number } {
  let minX = 1
  let maxX = 0
  let minY = 1
  let maxY = 0
  for (const p of landmarks) {
    if (!isVisible(p)) continue
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  return { height: maxY - minY, cx: (minX + maxX) / 2 }
}

export class FramingGuide {
  private candidate: Advice | null = null
  private since = 0
  private spoken: Advice | null = null
  private settled = false
  private lostSince: number | null = null
  private seenPerson = false

  /** Returns the advice to speak now, or null. Tracking-lost advice is still allowed once positioned. */
  observe(f: FrameInput): Advice | null {
    const a = this.assess(f)
    if (a === 'none') {
      if (!this.seenPerson) return null
      this.lostSince ??= f.t
      return f.t - this.lostSince >= FRAMING.trackLostMs ? this.decide('track', f.t) : null
    }
    this.seenPerson = true
    this.lostSince = null
    if (this.settled) return null
    return this.decide(a, f.t)
  }

  private assess(f: FrameInput): Advice | 'none' {
    const lm = f.landmarks ?? []
    if (lm.filter((p) => isVisible(p)).length < FRAMING.minPersonPoints) return 'none'
    const body = checkBody(f.landmarks, f.view)
    // checkBody's own "small in frame" note is not a missing part, so only missing parts count here.
    if (body.missing.length > 0) return body.tooClose ? 'far' : 'visible'
    const { height, cx } = extent(lm)
    if (height < FRAMING.smallBelow) return 'close'
    if (height > FRAMING.largeAbove) return 'far'
    const offset = cx - 0.5
    // A person on the left of the picture must move to the picture's right, and the reverse.
    if (offset < -FRAMING.sideBand) return userDirection('right', f.mirrored)
    if (offset > FRAMING.sideBand) return userDirection('left', f.mirrored)
    return 'good'
  }

  private decide(a: Advice, t: number): Advice | null {
    if (a !== this.candidate) {
      this.candidate = a
      this.since = t
      return null
    }
    if (t - this.since < FRAMING.persistMs || a === this.spoken) return null
    this.spoken = a
    if (a === 'good') this.settled = true
    return a
  }
}
