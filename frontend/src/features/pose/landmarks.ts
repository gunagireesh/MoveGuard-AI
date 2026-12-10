import type { NormalizedLandmark } from '@mediapipe/tasks-vision'

/** The 33 landmarks MediaPipe Pose Landmarker returns, in index order. */
export const LANDMARK_NAMES = [
  'Nose',
  'Left eye (inner)',
  'Left eye',
  'Left eye (outer)',
  'Right eye (inner)',
  'Right eye',
  'Right eye (outer)',
  'Left ear',
  'Right ear',
  'Mouth (left)',
  'Mouth (right)',
  'Left shoulder',
  'Right shoulder',
  'Left elbow',
  'Right elbow',
  'Left wrist',
  'Right wrist',
  'Left pinky',
  'Right pinky',
  'Left index',
  'Right index',
  'Left thumb',
  'Right thumb',
  'Left hip',
  'Right hip',
  'Left knee',
  'Right knee',
  'Left ankle',
  'Right ankle',
  'Left heel',
  'Right heel',
  'Left foot index',
  'Right foot index',
] as const

export const LM = {
  nose: 0,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
  leftHeel: 29,
  rightHeel: 30,
  leftFoot: 31,
  rightFoot: 32,
} as const

/** A landmark counts as visible when MediaPipe's visibility score is at least this. */
export const VISIBILITY_THRESHOLD = 0.5

/** Body parts shown in the visibility panel. Left/right are the person's own sides. */
export const JOINT_GROUPS: { label: string; left: number; right?: number }[] = [
  { label: 'Head', left: LM.nose },
  { label: 'Shoulders', left: LM.leftShoulder, right: LM.rightShoulder },
  { label: 'Elbows', left: LM.leftElbow, right: LM.rightElbow },
  { label: 'Wrists', left: LM.leftWrist, right: LM.rightWrist },
  { label: 'Hips', left: LM.leftHip, right: LM.rightHip },
  { label: 'Knees', left: LM.leftKnee, right: LM.rightKnee },
  { label: 'Ankles', left: LM.leftAnkle, right: LM.rightAnkle },
  { label: 'Heels', left: LM.leftHeel, right: LM.rightHeel },
  { label: 'Toes', left: LM.leftFoot, right: LM.rightFoot },
]

export type CameraView = 'front' | 'side'

export type BodyStatus = 'none' | 'partial' | 'full'

export interface BodyCheck {
  status: BodyStatus
  /** Plain-language problems, e.g. "Feet not visible: left heel, right ankle". Empty when status is "full". */
  issues: string[]
  /** Names of the required landmarks that are not visible, e.g. ["Left heel", "Right ankle"]. */
  missing: string[]
  /** True when required points are predicted above or below the frame: the person should step back. */
  tooClose: boolean
  visibleCount: number
}

const EDGE_MARGIN = 0.01

/** True when MediaPipe is confident the point is in view and it lies inside the frame. */
export function isVisible(lm: NormalizedLandmark | undefined, threshold = VISIBILITY_THRESHOLD): boolean {
  if (!lm) return false
  const inFrame = lm.x >= EDGE_MARGIN && lm.x <= 1 - EDGE_MARGIN && lm.y >= EDGE_MARGIN && lm.y <= 1 - EDGE_MARGIN
  return inFrame && (lm.visibility ?? 0) >= threshold
}

const HEAD = [LM.nose, LM.leftEar, LM.rightEar]
const SIDE_POINTS = {
  left: { upper: [LM.leftShoulder, LM.leftHip], knee: [LM.leftKnee], feet: [LM.leftAnkle, LM.leftHeel] },
  right: { upper: [LM.rightShoulder, LM.rightHip], knee: [LM.rightKnee], feet: [LM.rightAnkle, LM.rightHeel] },
} as const

type SideName = keyof typeof SIDE_POINTS
type Part = keyof (typeof SIDE_POINTS)['left']

const PART_ISSUE: Record<'front' | 'side', Record<Part, string>> = {
  front: { upper: 'Shoulders or hips not visible', knee: 'Knees not visible', feet: 'Feet not visible' },
  side: { upper: 'Shoulder or hip not visible', knee: 'Knee not visible', feet: 'Foot not visible' },
}

function lowerFirst(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1)
}

/** Points that MediaPipe placed above the top or below the bottom edge of the frame. */
function outsideVertically(landmarks: NormalizedLandmark[], ids: readonly number[]): boolean {
  return ids.some((i) => {
    const lm = landmarks[i]
    return lm !== undefined && (lm.y < EDGE_MARGIN || lm.y > 1 - EDGE_MARGIN)
  })
}

/**
 * Decides whether the whole body needed for a squat is in view.
 * Front view: both sides must be visible.
 * Side view: the side nearest the camera must be visible (the far side is often hidden).
 * Each issue names the exact landmarks that are missing.
 */
export function checkBody(landmarks: NormalizedLandmark[] | undefined, view: CameraView): BodyCheck {
  if (!landmarks || landmarks.length === 0) {
    return { status: 'none', issues: ['No person detected'], missing: [], tooClose: false, visibleCount: 0 }
  }

  const visibleCount = landmarks.filter((l) => isVisible(l)).length
  const issues: string[] = []
  const missing: string[] = []

  const head = HEAD.some((i) => isVisible(landmarks[i]))
  if (!head) {
    issues.push('Head not visible')
    missing.push('Head')
  }

  const notVisible = (ids: readonly number[]) => ids.filter((i) => !isVisible(landmarks[i]))
  const parts: Part[] = ['upper', 'knee', 'feet']

  let sidesToCheck: SideName[]
  if (view === 'front') {
    sidesToCheck = ['left', 'right']
  } else {
    // Use whichever side is more complete (the side nearest the camera).
    const score = (s: SideName) => parts.reduce((n, p) => n + (notVisible(SIDE_POINTS[s][p]).length === 0 ? 1 : 0), 0)
    const leftOk = score('left') === 3
    const rightOk = score('right') === 3
    sidesToCheck = leftOk || rightOk ? [] : [score('left') >= score('right') ? 'left' : 'right']
  }

  for (const part of parts) {
    const ids = sidesToCheck.flatMap((s) => notVisible(SIDE_POINTS[s][part]))
    if (ids.length > 0) {
      const names = ids.map((i) => lowerFirst(LANDMARK_NAMES[i]))
      issues.push(`${PART_ISSUE[view][part]}: ${names.join(', ')}`)
      missing.push(...ids.map((i) => LANDMARK_NAMES[i]))
    }
  }

  // Required points predicted above/below the frame mean the person is too close to fill it.
  const requiredIds = [...HEAD, ...sidesToCheck.flatMap((s) => parts.flatMap((p) => [...SIDE_POINTS[s][p]]))]
  const tooClose = missing.length > 0 && outsideVertically(landmarks, requiredIds)

  // Size in frame (only meaningful once the body is in view).
  if (issues.length === 0) {
    const ys = landmarks.map((l) => l.y)
    const height = Math.max(...ys) - Math.min(...ys)
    if (height < 0.35) issues.push('You look small in the frame. Move closer')
  }

  return {
    status: issues.length === 0 ? 'full' : 'partial',
    issues,
    missing,
    tooClose,
    visibleCount,
  }
}
