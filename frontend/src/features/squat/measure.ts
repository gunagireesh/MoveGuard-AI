import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { LM, checkBody, isVisible, type BodyCheck, type CameraView } from '../pose/landmarks'
import { angleAt, distance, inclinationFromVertical, midpoint, toPixels, type Point } from './geometry'

/**
 * Per-frame measurements from real MediaPipe landmarks.
 *
 * Front and side views are measured separately because a single 2D camera can
 * only measure what lies in the plane facing it:
 * - Front view: left/right alignment (knee over ankle, symmetry, hip height).
 *   Knee bend is foreshortened (the thigh points at the camera), so knee angles
 *   here are 2D front-plane angles, not true flexion. Hip angle, trunk lean and
 *   heels are not measured.
 * - Side view: depth, knee and hip flexion, trunk lean and heels, for the side
 *   nearest the camera only. Left/right comparisons are not possible.
 * Anything whose landmarks are not clearly visible is returned as null.
 */

export type Side = 'left' | 'right'

/** Stricter visibility for small points (heel, toes), whose estimates are noisier. */
export const STRICT_VISIBILITY = 0.75

/** Shoulder width / torso length. Facing the camera this is about 0.6–0.9; side-on about 0.1–0.35. */
export const FRONT_MIN_SHOULDER_RATIO = 0.4
export const SIDE_MAX_SHOULDER_RATIO = 0.5

const SIDE_IDS = {
  left: { shoulder: LM.leftShoulder, hip: LM.leftHip, knee: LM.leftKnee, ankle: LM.leftAnkle, heel: LM.leftHeel, toe: LM.leftFoot },
  right: { shoulder: LM.rightShoulder, hip: LM.rightHip, knee: LM.rightKnee, ankle: LM.rightAnkle, heel: LM.rightHeel, toe: LM.rightFoot },
} as const

export interface FrontMeasures {
  /** 2D front-plane knee angle (hip–knee–ankle). Not true knee flexion. */
  kneeAngle: { left: number | null; right: number | null }
  /**
   * How far each knee sits inside its ankle, toward the body's midline, in hip widths:
   *   inward = (|ankle.x − mid.x| − |knee.x − mid.x|) / hipWidth
   * Positive = knee closer to the midline than the ankle. Compared to standing in the analyser.
   */
  kneeInward: { left: number; right: number }
  /** (left hip y − right hip y) / leg length. Positive = left hip lower in the image. */
  hipTilt: number
}

export interface SideMeasures {
  side: Side
  kneeAngle: number | null
  hipAngle: number | null
  /** Trunk (hip→shoulder) angle from vertical, degrees. */
  trunkLean: number
  /** (hip y − knee y) / leg length. ≥ 0 means the hip joint is at or below knee height. */
  hipBelowKnee: number
  /** Heel and toe heights in leg lengths (y / legLength), only when both are clearly visible. */
  heel: { heelY: number; toeY: number } | null
}

export interface FrameMeasurement {
  t: number
  body: BodyCheck
  /** True when every point needed for this view is visible and the person faces the right way. */
  valid: boolean
  /** The person seems to face the wrong way for the selected view (raw, unsmoothed). */
  viewMismatch: boolean
  /** Vertical hip-above-ankle distance in pixels: the signal used to count reps. */
  hipHeight: number | null
  /** Hip→knee + knee→ankle in pixels, used to normalise distances. */
  legLength: number | null
  front: FrontMeasures | null
  side: SideMeasures | null
}

function px(landmarks: NormalizedLandmark[], id: number, w: number, h: number): Point {
  return toPixels(landmarks[id], w, h)
}

function allVisible(landmarks: NormalizedLandmark[], ids: number[], threshold?: number): boolean {
  return ids.every((i) => isVisible(landmarks[i], threshold))
}

/** Shoulder width relative to torso length, used to check the person faces the selected way. */
export function shoulderRatio(landmarks: NormalizedLandmark[], w: number, h: number): number | null {
  const ls = px(landmarks, LM.leftShoulder, w, h)
  const rs = px(landmarks, LM.rightShoulder, w, h)
  const lh = px(landmarks, LM.leftHip, w, h)
  const rh = px(landmarks, LM.rightHip, w, h)
  const torso = distance(midpoint(ls, rs), midpoint(lh, rh))
  if (torso < 1) return null
  return Math.abs(ls.x - rs.x) / torso
}

/** Picks the side nearest the camera: the one MediaPipe sees most clearly. Sticks to `preferred` unless the other is clearly better. */
export function pickNearSide(landmarks: NormalizedLandmark[], preferred: Side | null): Side {
  const score = (s: Side) => {
    const ids = SIDE_IDS[s]
    return [ids.shoulder, ids.hip, ids.knee, ids.ankle].reduce((sum, i) => sum + (landmarks[i]?.visibility ?? 0), 0)
  }
  const l = score('left')
  const r = score('right')
  if (preferred && Math.abs(l - r) < 0.4) return preferred
  return l >= r ? 'left' : 'right'
}

function legLengthOf(landmarks: NormalizedLandmark[], s: Side, w: number, h: number): number {
  const ids = SIDE_IDS[s]
  return distance(px(landmarks, ids.hip, w, h), px(landmarks, ids.knee, w, h)) + distance(px(landmarks, ids.knee, w, h), px(landmarks, ids.ankle, w, h))
}

function invalid(t: number, body: BodyCheck, viewMismatch = false): FrameMeasurement {
  return { t, body, valid: false, viewMismatch, hipHeight: null, legLength: null, front: null, side: null }
}

export function measureFrame(
  landmarks: NormalizedLandmark[] | undefined,
  view: CameraView,
  width: number,
  height: number,
  t: number,
  preferredSide: Side | null = null,
): FrameMeasurement {
  const body = checkBody(landmarks, view)
  if (!landmarks || body.status !== 'full' || width <= 0 || height <= 0) return invalid(t, body)

  const ratio = shoulderRatio(landmarks, width, height)
  const viewMismatch = ratio !== null && (view === 'front' ? ratio < FRONT_MIN_SHOULDER_RATIO : ratio > SIDE_MAX_SHOULDER_RATIO)

  if (view === 'front') {
    const L = SIDE_IDS.left
    const R = SIDE_IDS.right
    const needed = [L.hip, R.hip, L.knee, R.knee, L.ankle, R.ankle]
    if (!allVisible(landmarks, needed)) return invalid(t, body, viewMismatch)

    const p = (id: number) => px(landmarks, id, width, height)
    const lh = p(L.hip), rh = p(R.hip), lk = p(L.knee), rk = p(R.knee), la = p(L.ankle), ra = p(R.ankle)
    const hipWidth = distance(lh, rh)
    const legLength = (legLengthOf(landmarks, 'left', width, height) + legLengthOf(landmarks, 'right', width, height)) / 2
    if (hipWidth < 1 || legLength < 1) return invalid(t, body, viewMismatch)

    const mid = midpoint(lh, rh)
    const inward = (knee: Point, ankle: Point) => (Math.abs(ankle.x - mid.x) - Math.abs(knee.x - mid.x)) / hipWidth

    return {
      t,
      body,
      valid: true,
      viewMismatch,
      hipHeight: (la.y + ra.y) / 2 - mid.y,
      legLength,
      front: {
        kneeAngle: { left: angleAt(lh, lk, la), right: angleAt(rh, rk, ra) },
        kneeInward: { left: inward(lk, la), right: inward(rk, ra) },
        hipTilt: (lh.y - rh.y) / legLength,
      },
      side: null,
    }
  }

  // Side view: measure the near side only.
  const s = pickNearSide(landmarks, preferredSide)
  const ids = SIDE_IDS[s]
  if (!allVisible(landmarks, [ids.shoulder, ids.hip, ids.knee, ids.ankle])) return invalid(t, body, viewMismatch)

  const p = (id: number) => px(landmarks, id, width, height)
  const sh = p(ids.shoulder), hp = p(ids.hip), kn = p(ids.knee), an = p(ids.ankle)
  const legLength = legLengthOf(landmarks, s, width, height)
  if (legLength < 1) return invalid(t, body, viewMismatch)

  const heelReliable = allVisible(landmarks, [ids.heel, ids.toe], STRICT_VISIBILITY)
  return {
    t,
    body,
    valid: true,
    viewMismatch,
    hipHeight: an.y - hp.y,
    legLength,
    front: null,
    side: {
      side: s,
      kneeAngle: angleAt(hp, kn, an),
      hipAngle: angleAt(sh, hp, kn),
      trunkLean: inclinationFromVertical(hp, sh),
      hipBelowKnee: (hp.y - kn.y) / legLength,
      heel: heelReliable ? { heelY: p(ids.heel).y / legLength, toeY: p(ids.toe).y / legLength } : null,
    },
  }
}
