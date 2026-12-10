import ChecklistItem from '../ui/ChecklistItem'
import type { CameraStatus } from '../../hooks/useCamera'
import type { ModelStatus, TrackingStats } from '../../hooks/usePoseTracking'
import type { Delegate } from '../../features/pose/poseLandmarker'
import { lightingLevel } from '../../features/pose/brightness'

interface Props {
  cameraStatus: CameraStatus
  cameraLabel?: string
  modelStatus: ModelStatus
  delegate: Delegate | null
  stats: TrackingStats | null
}

export default function TrackingStatusPanel({ cameraStatus, cameraLabel, modelStatus, delegate, stats }: Props) {
  const live = cameraStatus === 'live'

  const camera = {
    idle: { status: 'idle', label: 'Off', detail: 'Press Start camera to begin.' },
    requesting: { status: 'checking', label: 'Waiting', detail: 'Waiting for camera permission.' },
    live: { status: 'ready', label: 'Live', detail: cameraLabel ?? 'Camera is streaming.' },
    error: { status: 'blocked', label: 'Error', detail: 'See the message on the preview.' },
  } as const

  const model = {
    idle: { status: 'idle', label: 'Not loaded', detail: 'Loads when the camera starts.' },
    loading: { status: 'checking', label: 'Loading', detail: 'Loading MediaPipe Pose Landmarker (lite).' },
    ready: { status: 'ready', label: 'Ready', detail: `MediaPipe Pose Landmarker (lite), running on ${delegate === 'GPU' ? 'the GPU' : 'the CPU'}.` },
    error: { status: 'blocked', label: 'Failed', detail: 'The model files could not be loaded.' },
  } as const

  const body = stats?.body
  const lighting = stats?.brightness != null ? lightingLevel(stats.brightness) : null

  return (
    <ul className="check-list">
      <ChecklistItem title="Camera" detail={camera[cameraStatus].detail} status={camera[cameraStatus].status} statusLabel={camera[cameraStatus].label} />
      <ChecklistItem title="Pose model" detail={model[modelStatus].detail} status={model[modelStatus].status} statusLabel={model[modelStatus].label} />
      <ChecklistItem
        title="Body detection"
        detail={!body ? 'Starts once the camera and model are ready.' : body.status === 'full' ? 'Everything needed for a squat is in view.' : body.issues.join(' · ')}
        status={!body ? 'idle' : body.status === 'full' ? 'ready' : body.status === 'partial' ? 'warning' : 'blocked'}
        statusLabel={!body ? 'Waiting' : body.status === 'full' ? 'Full body' : body.status === 'partial' ? 'Partial' : 'No person'}
      />
      <ChecklistItem
        title="Lighting"
        detail={
          lighting === null
            ? 'Measured from the live video.'
            : lighting === 'low'
              ? 'The scene is dark. Turn on more lights or face a window.'
              : lighting === 'bright'
                ? 'The image looks washed out. Avoid strong light behind or into the camera.'
                : 'Brightness looks fine.'
        }
        status={lighting === null ? 'idle' : lighting === 'ok' ? 'ready' : 'warning'}
        statusLabel={lighting === null ? 'Waiting' : lighting === 'ok' ? 'OK' : lighting === 'low' ? 'Low light' : 'Too bright'}
      />
      <ChecklistItem
        title="Tracking speed"
        detail={live && stats ? `${stats.fps.toFixed(0)} frames/s · ${stats.inferenceMs.toFixed(0)} ms per frame` : 'Measured while tracking.'}
        status={!live || !stats ? 'idle' : stats.fps >= 15 ? 'ready' : 'warning'}
        statusLabel={!live || !stats ? 'Waiting' : stats.fps >= 15 ? 'Smooth' : 'Slow'}
      />
      <ChecklistItem title="Privacy" detail="Video stays in this browser. Nothing is uploaded or recorded." status="ready" statusLabel="On device" />
    </ul>
  )
}
