import { useEffect, useRef, useState } from 'react'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import Disclaimer from '../components/ui/Disclaimer'
import CameraViewport from '../components/camera/CameraViewport'
import CameraControls from '../components/camera/CameraControls'
import TrackingStatusPanel from '../components/camera/TrackingStatusPanel'
import LandmarkVisibilityPanel from '../components/camera/LandmarkVisibilityPanel'
import PositioningGuide from '../components/camera/PositioningGuide'
import SquatLivePanel from '../components/squat/SquatLivePanel'
import SessionSummaryCard from '../components/squat/SessionSummaryCard'
import { useCamera } from '../hooks/useCamera'
import { usePoseTracking } from '../hooks/usePoseTracking'
import { useSquatSession } from '../hooks/useSquatSession'
import type { CameraView } from '../features/pose/landmarks'

export default function CameraAssessment() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [view, setView] = useState<CameraView>('front')
  const [mirrorOverride, setMirrorOverride] = useState<boolean | null>(null)

  const camera = useCamera()
  const squat = useSquatSession(view)
  const pose = usePoseTracking({
    videoRef,
    canvasRef,
    active: camera.status === 'live' && camera.stream !== null,
    view,
    onFrame: squat.handleFrame,
  })

  const trackingLive = camera.status === 'live' && pose.modelStatus === 'ready'

  // If the camera stops or fails mid-session, end the session with what was measured so far.
  const { running, finish } = squat
  useEffect(() => {
    if (running && !trackingLive) finish()
  }, [running, trackingLive, finish])

  // Selfie-style cameras are mirrored by default (feels natural); rear cameras are not.
  const mirrored = mirrorOverride ?? camera.facingMode !== 'environment'
  const activeLabel = camera.devices.find((d) => d.deviceId === camera.activeDeviceId)?.label

  const start = (deviceId?: string) => {
    void pose.ensureModel() // load the model while the user answers the permission prompt
    void camera.start(deviceId)
  }

  const selectDevice = (deviceId: string) => {
    setMirrorOverride(null)
    start(deviceId)
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Camera Assessment"
        title="Live squat analysis"
        description="Check that MoveGuard can see your whole body, then start a squat session. Reps, joint angles and observations come from live MediaPipe landmarks, processed on this device."
      />

      <div className="grid grid--2-1">
        <Card title="Camera preview" subtitle="Skeleton drawn from live MediaPipe landmarks" variant="dark">
          <CameraViewport
            videoRef={videoRef}
            canvasRef={canvasRef}
            stream={camera.stream}
            cameraStatus={camera.status}
            cameraError={camera.error}
            modelStatus={pose.modelStatus}
            trackingError={pose.trackingError}
            bodyStatus={pose.stats?.body.status ?? null}
            tooClose={pose.stats?.body.tooClose ?? false}
            mirrored={mirrored}
            onStart={() => start()}
            onRetry={() => start(camera.activeDeviceId)}
          />
          <CameraControls
            status={camera.status}
            devices={camera.devices}
            activeDeviceId={camera.activeDeviceId}
            view={view}
            viewLocked={squat.running}
            mirrored={mirrored}
            onStart={() => start(camera.activeDeviceId)}
            onStop={camera.stop}
            onRetry={() => start(camera.activeDeviceId)}
            onSelectDevice={selectDevice}
            onViewChange={setView}
            onMirrorChange={setMirrorOverride}
          />
        </Card>

        <Card title="Tracking status" subtitle="Live checks from the camera feed">
          <TrackingStatusPanel
            cameraStatus={camera.status}
            cameraLabel={activeLabel}
            modelStatus={pose.modelStatus}
            delegate={pose.delegate}
            stats={pose.stats}
          />
        </Card>
      </div>

      <Card
        title="Squat session"
        subtitle={view === 'front' ? 'Front view: knee alignment and left/right symmetry' : 'Side view: depth, knee and hip angles, trunk lean and heels'}
      >
        <SquatLivePanel
          view={view}
          running={squat.running}
          live={squat.live}
          canStart={trackingLive}
          bodyFull={pose.stats?.body.status === 'full'}
          onStart={squat.start}
          onFinish={squat.finish}
        />
      </Card>

      {squat.summary && (
        <Card title="Session summary" subtitle="Movement observations from this session, not a diagnosis">
          <SessionSummaryCard summary={squat.summary} />
        </Card>
      )}

      <div className="grid grid--2">
        <Card title="Landmark visibility" subtitle="MediaPipe’s visibility score for each body point">
          <LandmarkVisibilityPanel visibility={pose.stats?.visibility ?? null} />
        </Card>
        <Card title="Position your camera" subtitle={view === 'front' ? 'Front view selected' : 'Side view selected'}>
          <PositioningGuide view={view} />
        </Card>
      </div>

      <Disclaimer compact />
    </div>
  )
}
