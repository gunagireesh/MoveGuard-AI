import { useEffect, useState, type RefObject } from 'react'
import { AlertTriangle, Camera, Loader2, MoveDiagonal2, RotateCcw } from 'lucide-react'
import Button from '../ui/Button'
import type { CameraError, CameraStatus } from '../../hooks/useCamera'
import type { ModelStatus } from '../../hooks/usePoseTracking'
import type { BodyStatus } from '../../features/pose/landmarks'

interface CameraViewportProps {
  videoRef: RefObject<HTMLVideoElement | null>
  canvasRef: RefObject<HTMLCanvasElement | null>
  stream: MediaStream | null
  cameraStatus: CameraStatus
  cameraError: CameraError | null
  modelStatus: ModelStatus
  trackingError: string | null
  bodyStatus: BodyStatus | null
  /** True when head or feet fall outside the frame, so the person should step back. */
  tooClose: boolean
  mirrored: boolean
  onStart: () => void
  onRetry: () => void
}

const BODY_LABEL: Record<BodyStatus, string> = {
  full: 'Full body visible',
  partial: 'Body partly visible',
  none: 'No person detected',
}

export default function CameraViewport(props: CameraViewportProps) {
  const { videoRef, canvasRef, stream, cameraStatus, cameraError, modelStatus, trackingError, bodyStatus, tooClose, mirrored } = props
  const [aspect, setAspect] = useState(16 / 9)

  // Size the preview to the camera's real shape (portrait on most phones, landscape on laptops).
  const updateAspect = () => {
    const v = videoRef.current
    if (v && v.videoWidth > 0 && v.videoHeight > 0) setAspect(v.videoWidth / v.videoHeight)
  }

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.srcObject = stream
    if (stream) {
      video.play().catch((err: unknown) => console.warn('[camera] video.play() failed', err))
    }
  }, [stream, videoRef])

  const live = cameraStatus === 'live' && stream !== null
  const modelError = modelStatus === 'error'
  const showError = cameraStatus === 'error' || modelError || trackingError !== null

  return (
    <div className="viewport">
      {/* Video and skeleton share one container, so mirroring flips both together and they stay aligned. */}
      <div className={`viewport__stage ${mirrored ? 'viewport__stage--mirrored' : ''}`} hidden={!live} style={{ aspectRatio: aspect }}>
        <video
          ref={videoRef}
          className="viewport__video"
          muted
          playsInline
          autoPlay
          onLoadedMetadata={updateAspect}
          onResize={updateAspect}
        />
        <canvas ref={canvasRef} className="viewport__canvas" />
      </div>

      {live && modelStatus === 'ready' && bodyStatus && !showError && (
        <span className={`viewport__chip viewport__chip--${bodyStatus}`}>{BODY_LABEL[bodyStatus]}</span>
      )}

      {live && modelStatus === 'ready' && tooClose && !showError && (
        <div className="viewport__banner" role="status">
          <MoveDiagonal2 size={18} aria-hidden="true" />
          <span>Move farther from the camera so your head and feet fit in the frame.</span>
        </div>
      )}

      {live && modelStatus === 'loading' && (
        <span className="viewport__chip viewport__chip--loading">
          <Loader2 size={14} className="spin" aria-hidden="true" /> Loading pose model…
        </span>
      )}

      {!live && !showError && (
        <div className="viewport__overlay">
          {cameraStatus === 'requesting' ? (
            <>
              <Loader2 size={32} className="spin" aria-hidden="true" />
              <p>Waiting for camera permission…</p>
              <p className="viewport__small">Choose “Allow” in your browser’s prompt.</p>
            </>
          ) : (
            <>
              <div className="viewport__guide" aria-hidden="true" />
              <Camera size={32} aria-hidden="true" />
              <p>The camera is off.</p>
              <p className="viewport__small">Video is processed on this device and is never uploaded or recorded.</p>
              <Button onClick={props.onStart} icon={<Camera size={18} aria-hidden="true" />}>
                Start camera
              </Button>
            </>
          )}
        </div>
      )}

      {showError && (
        <div className="viewport__overlay viewport__overlay--error" role="alert">
          <AlertTriangle size={32} aria-hidden="true" />
          {cameraError ? (
            <>
              <p className="viewport__error-title">{cameraError.title}</p>
              <p className="viewport__small">{cameraError.hint}</p>
            </>
          ) : modelError ? (
            <>
              <p className="viewport__error-title">The pose model could not load</p>
              <p className="viewport__small">
                Check your connection to the dev server and that public/models/pose_landmarker_lite.task exists, then press
                Retry.
              </p>
            </>
          ) : (
            <p className="viewport__error-title">{trackingError}</p>
          )}
          <Button onClick={props.onRetry} icon={<RotateCcw size={18} aria-hidden="true" />}>
            Retry
          </Button>
        </div>
      )}
    </div>
  )
}
