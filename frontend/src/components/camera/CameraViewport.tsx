import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import { AlertTriangle, Camera, Loader2, RotateCcw } from 'lucide-react'
import Button from '../ui/Button'
import { useT } from '../../i18n'
import type { CameraError, CameraStatus } from '../../hooks/useCamera'
import type { ModelStatus } from '../../hooks/usePoseTracking'

interface CameraViewportProps {
  videoRef: RefObject<HTMLVideoElement | null>
  canvasRef: RefObject<HTMLCanvasElement | null>
  stream: MediaStream | null
  cameraStatus: CameraStatus
  cameraError: CameraError | null
  modelStatus: ModelStatus
  trackingError: string | null
  mirrored: boolean
  onStart: () => void
  onRetry: () => void
  /** Drawn over the picture: counter, corrections, buttons. Never mirrored. */
  children?: ReactNode
}

export default function CameraViewport(props: CameraViewportProps) {
  const t = useT()
  const { videoRef, canvasRef, stream, cameraStatus, cameraError, modelStatus, trackingError, mirrored } = props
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
  const showError = cameraStatus === 'error' || modelStatus === 'error' || trackingError !== null

  return (
    <div className="viewport">
      {/* Video and skeleton share one container, so mirroring flips both together and they stay aligned. */}
      <div className={`viewport__stage ${mirrored ? 'viewport__stage--mirrored' : ''}`} hidden={!live} style={{ aspectRatio: aspect }}>
        <video ref={videoRef} className="viewport__video" muted playsInline autoPlay onLoadedMetadata={updateAspect} onResize={updateAspect} />
        <canvas ref={canvasRef} className="viewport__canvas" />
      </div>

      {live && modelStatus === 'loading' && (
        <span className="viewport__chip viewport__chip--loading">
          <Loader2 size={14} className="spin" aria-hidden="true" /> {t('w.modelLoading')}
        </span>
      )}

      {!live && !showError && (
        <div className="viewport__overlay">
          {cameraStatus === 'requesting' ? (
            <>
              <Loader2 size={32} className="spin" aria-hidden="true" />
              <p>{t('w.camAsk')}</p>
            </>
          ) : (
            <>
              <div className="viewport__guide" aria-hidden="true" />
              <Camera size={32} aria-hidden="true" />
              <p>{t('w.camOff')}</p>
              <Button onClick={props.onStart} icon={<Camera size={20} aria-hidden="true" />}>
                {t('w.startCamera')}
              </Button>
              <p className="viewport__small">{t('w.camPrivate')}</p>
            </>
          )}
        </div>
      )}

      {live && !showError && props.children}

      {showError && (
        <div className="viewport__overlay viewport__overlay--error" role="alert">
          <AlertTriangle size={32} aria-hidden="true" />
          <p className="viewport__error-title">{cameraError ? cameraError.title : t('w.modelError')}</p>
          {cameraError && <p className="viewport__small">{cameraError.hint}</p>}
          <Button onClick={props.onRetry} icon={<RotateCcw size={18} aria-hidden="true" />}>
            {t('c.retry')}
          </Button>
        </div>
      )}
    </div>
  )
}
