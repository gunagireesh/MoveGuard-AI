import { PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision'
import { VISIBILITY_THRESHOLD } from './landmarks'

const COLOR_GOOD = '#ff6a2b'
const COLOR_LOW = 'rgba(154, 166, 191, 0.55)'
const COLOR_JOINT = '#ffffff'

/**
 * Copies the current video frame onto the canvas. Called just before detection,
 * so the picture on screen is exactly the frame the skeleton was computed from
 * (the live <video> underneath would otherwise run ahead of the skeleton).
 */
export function drawFrame(ctx: CanvasRenderingContext2D, video: HTMLVideoElement) {
  const { width, height } = ctx.canvas
  ctx.drawImage(video, 0, 0, width, height)
}

/**
 * Draws the skeleton in the canvas's own pixel space. The canvas has the same
 * size as the video frame, so normalised landmark coordinates map 1:1.
 * Mirroring is done with CSS on the shared container, never here.
 * Pass clear = false to draw on top of a frame copied with drawFrame().
 */
export function drawPose(ctx: CanvasRenderingContext2D, landmarks: NormalizedLandmark[] | undefined, clear = true) {
  const { width, height } = ctx.canvas
  if (clear) ctx.clearRect(0, 0, width, height)
  if (!landmarks) return

  const scale = Math.max(width, height) / 720
  ctx.lineCap = 'round'

  for (const { start, end } of PoseLandmarker.POSE_CONNECTIONS) {
    const a = landmarks[start]
    const b = landmarks[end]
    if (!a || !b) continue
    const good = Math.min(a.visibility ?? 0, b.visibility ?? 0) >= VISIBILITY_THRESHOLD
    ctx.strokeStyle = good ? COLOR_GOOD : COLOR_LOW
    ctx.lineWidth = (good ? 4 : 2) * scale
    ctx.beginPath()
    ctx.moveTo(a.x * width, a.y * height)
    ctx.lineTo(b.x * width, b.y * height)
    ctx.stroke()
  }

  for (const lm of landmarks) {
    const good = (lm.visibility ?? 0) >= VISIBILITY_THRESHOLD
    ctx.beginPath()
    ctx.arc(lm.x * width, lm.y * height, (good ? 5 : 3) * scale, 0, Math.PI * 2)
    ctx.fillStyle = good ? COLOR_JOINT : COLOR_LOW
    ctx.fill()
    if (good) {
      ctx.lineWidth = 2 * scale
      ctx.strokeStyle = COLOR_GOOD
      ctx.stroke()
    }
  }
}
