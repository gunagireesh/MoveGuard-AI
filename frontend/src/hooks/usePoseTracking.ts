import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { NormalizedLandmark, PoseLandmarker } from '@mediapipe/tasks-vision'
import { loadPoseLandmarker, type Delegate } from '../features/pose/poseLandmarker'
import { drawFrame, drawPose } from '../features/pose/drawPose'
import { checkBody, type BodyCheck, type CameraView } from '../features/pose/landmarks'
import { measureBrightness } from '../features/pose/brightness'

export type ModelStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface TrackingStats {
  body: BodyCheck
  /** Visibility score (0–1) for each of the 33 landmarks, or null when no person is detected. */
  visibility: number[] | null
  fps: number
  inferenceMs: number
  brightness: number | null
}

/** One processed video frame, handed to analysis code (for example the squat analyser). */
export interface PoseFrame {
  /** Landmarks of the detected person, or undefined when nobody was found. */
  landmarks: NormalizedLandmark[] | undefined
  /** performance.now() time of the frame, in milliseconds. */
  timestamp: number
  /** Video frame size in pixels, needed to measure angles without distortion. */
  width: number
  height: number
}

const UI_UPDATE_MS = 250
const BRIGHTNESS_EVERY_N_UPDATES = 4

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number
  cancelVideoFrameCallback?: (handle: number) => void
}

interface Options {
  videoRef: RefObject<HTMLVideoElement | null>
  canvasRef: RefObject<HTMLCanvasElement | null>
  /** Tracking runs only while this is true and the model is ready. */
  active: boolean
  view: CameraView
  /** Called for every processed frame, inside the detection loop. Keep it fast. */
  onFrame?: (frame: PoseFrame) => void
}

/**
 * Runs MediaPipe Pose Landmarker on the live video, in the browser.
 * Drawing happens every processed frame; React state is only updated 4 times
 * a second so the page stays responsive on phones.
 */
export function usePoseTracking({ videoRef, canvasRef, active, view, onFrame }: Options) {
  const landmarkerRef = useRef<PoseLandmarker | null>(null)
  const loadingRef = useRef<Promise<boolean> | null>(null)
  const viewRef = useRef(view)
  const onFrameRef = useRef(onFrame)
  const [modelStatus, setModelStatus] = useState<ModelStatus>('idle')
  const [delegate, setDelegate] = useState<Delegate | null>(null)
  const [trackingError, setTrackingError] = useState<string | null>(null)
  const [stats, setStats] = useState<TrackingStats | null>(null)

  useEffect(() => {
    viewRef.current = view
  }, [view])

  useEffect(() => {
    onFrameRef.current = onFrame
  }, [onFrame])

  /** Loads the model once; later calls reuse it. Resolves to true when ready. */
  const ensureModel = useCallback((): Promise<boolean> => {
    if (landmarkerRef.current) return Promise.resolve(true)
    if (loadingRef.current) return loadingRef.current
    setModelStatus('loading')
    loadingRef.current = loadPoseLandmarker()
      .then(({ landmarker, delegate: d }) => {
        landmarkerRef.current = landmarker
        setDelegate(d)
        setModelStatus('ready')
        return true
      })
      .catch((err: unknown) => {
        console.error('[pose] Model failed to load', err)
        setModelStatus('error')
        return false
      })
      .finally(() => {
        loadingRef.current = null
      })
    return loadingRef.current
  }, [])

  // Detection loop.
  useEffect(() => {
    const video = videoRef.current as VideoWithFrameCallback | null
    const canvas = canvasRef.current
    const landmarker = landmarkerRef.current
    if (!active || modelStatus !== 'ready' || !video || !canvas || !landmarker) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const sampler = document.createElement('canvas')

    let cancelled = false
    let handle = 0
    let usingFrameCallback = false
    let lastVideoTime = -1
    let latest: NormalizedLandmark[] | undefined
    let frames = 0
    let inferenceTotal = 0
    let windowStart = performance.now()
    let tick = 0
    let brightness: number | null = null

    setTrackingError(null)

    const schedule = () => {
      if (cancelled) return
      if (typeof video.requestVideoFrameCallback === 'function') {
        usingFrameCallback = true
        handle = video.requestVideoFrameCallback(step)
      } else {
        handle = requestAnimationFrame(step)
      }
    }

    function step() {
      if (cancelled || !video || !canvas || !ctx || !landmarker) return
      if (video.readyState >= 2 && video.videoWidth > 0 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
        }
        try {
          // Copy the frame first, then detect on that same frame, then draw the skeleton on top,
          // so the picture and the skeleton always match (no lag behind the live video).
          drawFrame(ctx, video)
          const t0 = performance.now()
          const result = landmarker.detectForVideo(video, t0)
          inferenceTotal += performance.now() - t0
          frames += 1
          latest = result.landmarks[0]
          drawPose(ctx, latest, false)
        } catch (err) {
          console.error('[pose] Detection failed', err)
          setTrackingError('Pose detection stopped unexpectedly. Press Retry.')
          return
        }
        try {
          onFrameRef.current?.({ landmarks: latest, timestamp: performance.now(), width: canvas.width, height: canvas.height })
        } catch (err) {
          console.error('[pose] Frame analysis failed', err) // analysis bugs must not stop the camera
        }
      }
      schedule()
    }

    const publish = window.setInterval(() => {
      const now = performance.now()
      const seconds = (now - windowStart) / 1000
      if (tick % BRIGHTNESS_EVERY_N_UPDATES === 0) brightness = measureBrightness(video, sampler)
      tick += 1
      setStats({
        body: checkBody(latest, viewRef.current),
        visibility: latest ? latest.map((l) => l.visibility ?? 0) : null,
        fps: seconds > 0 ? frames / seconds : 0,
        inferenceMs: frames > 0 ? inferenceTotal / frames : 0,
        brightness,
      })
      frames = 0
      inferenceTotal = 0
      windowStart = now
    }, UI_UPDATE_MS)

    schedule()

    return () => {
      cancelled = true
      if (usingFrameCallback) video.cancelVideoFrameCallback?.(handle)
      else cancelAnimationFrame(handle)
      window.clearInterval(publish)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      setStats(null)
    }
  }, [active, modelStatus, videoRef, canvasRef])

  // Free the model when leaving the page.
  useEffect(
    () => () => {
      landmarkerRef.current?.close()
      landmarkerRef.current = null
    },
    [],
  )

  return { modelStatus, delegate, trackingError, stats, ensureModel }
}
