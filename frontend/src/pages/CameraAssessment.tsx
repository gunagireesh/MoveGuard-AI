import { useCallback, useEffect, useRef, useState } from 'react'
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
import type { PoseFrame } from '../hooks/usePoseTracking'
import AssistantDrawer from '../components/assistant/AssistantDrawer'
import SOSButton from '../components/emergency/SOSButton'
import RestTimer from '../components/workout/RestTimer'
import WorkoutSettingsPanel from '../components/workout/WorkoutSettingsPanel'
import { contextFromLive, contextFromSummary, emptyContext } from '../features/assistant/context'
import { DistressDetector } from '../features/emergency/distressDetector'
import { useEmergency } from '../features/emergency/emergencyContext'
import { getProfile, updateSettings, useProfile } from '../features/profile/profileStore'
import { speak } from '../features/voice/speech'

export default function CameraAssessment() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [view, setView] = useState<CameraView>('front')
  const [mirrorOverride, setMirrorOverride] = useState<boolean | null>(null)

  const profile = useProfile()
  const { settings } = profile
  const emergency = useEmergency()
  const camera = useCamera()
  const squat = useSquatSession(view, settings.targetReps)

  // Experimental possible-fall check-in: runs on the same landmarks, only during a running session.
  const detectorRef = useRef(new DistressDetector())
  const detectRef = useRef({ on: false, start: emergency.startCheckIn })
  const detectOn = squat.running && !squat.paused && !emergency.active && settings.distressDetection
  useEffect(() => {
    detectRef.current = { on: detectOn, start: emergency.startCheckIn }
  }, [detectOn, emergency.startCheckIn])
  const { handleFrame } = squat
  const onFrame = useCallback(
    (frame: PoseFrame) => {
      handleFrame(frame)
      const d = detectRef.current
      if (!d.on) return
      const ev = detectorRef.current.push(frame.landmarks, frame.timestamp, frame.width, frame.height)
      if (ev) d.start(ev.detail)
    },
    [handleFrame],
  )

  const pose = usePoseTracking({
    videoRef,
    canvasRef,
    active: camera.status === 'live' && camera.stream !== null,
    view,
    onFrame,
  })

  // The emergency screen can pause, resume or stop this workout.
  const { pause, resume, finish: finishSession } = squat
  const { registerWorkout } = emergency
  useEffect(() => {
    registerWorkout({ pause, resume, stop: finishSession })
    return () => registerWorkout(null)
  }, [registerWorkout, pause, resume, finishSession])

  // Voice coaching: speak each new rep and the target.
  const reps = squat.live?.reps ?? 0
  const lastSpoken = useRef(0)
  useEffect(() => {
    if (!squat.running) {
      lastSpoken.current = 0
      return
    }
    if (reps > lastSpoken.current) {
      lastSpoken.current = reps
      if (getProfile().settings.voiceCoaching) speak(reps === settings.targetReps ? `${reps}. Target reached. Well done.` : String(reps), { interrupt: true })
    }
  }, [reps, squat.running, settings.targetReps])

  // Live data for the assistant. Read through refs so the chat sees the latest numbers.
  const liveRef = useRef(squat.live)
  const summaryRef = useRef(squat.summary)
  useEffect(() => {
    liveRef.current = squat.live
    summaryRef.current = squat.summary
  }, [squat.live, squat.summary])
  const getContext = useCallback(() => {
    const { targetReps, targetDepth } = getProfile().settings
    if (liveRef.current) return contextFromLive(liveRef.current, targetReps, targetDepth)
    if (summaryRef.current) return contextFromSummary(summaryRef.current, targetReps, targetDepth)
    return emptyContext(targetReps, targetDepth)
  }, [])

  const trackingLive = camera.status === 'live' && pose.modelStatus === 'ready'

  // If the camera stops or fails mid-session, end the session with what was measured so far.
  const { running, finish } = squat
  useEffect(() => {
    if (running && !trackingLive) finish()
  }, [running, trackingLive, finish])

  // Selfie-style cameras are mirrored by default (feels natural); rear cameras are not.
  const mirrored = mirrorOverride ?? camera.facingMode !== 'environment'
  const activeLabel = camera.devices.find((d) => d.deviceId === camera.activeDeviceId)?.label

  const startSession = () => {
    detectorRef.current.reset()
    squat.start()
  }

  const start = (deviceId?: string) => {
    void pose.ensureModel() // load the model while the user answers the permission prompt
    void camera.start(deviceId)
  }

  const selectDevice = (deviceId: string) => {
    setMirrorOverride(null)
    start(deviceId)
  }

  return (
    <div className="page page--fab">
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
          onStart={startSession}
          onFinish={squat.finish}
          targetReps={settings.targetReps}
          paused={squat.paused}
        />
      </Card>

      <div className="grid grid--2">
        <Card title="Workout settings" subtitle="Saved on this device">
          <WorkoutSettingsPanel view={view} locked={squat.running} />
        </Card>
        <Card title="Rest timer" subtitle="Rest between sets">
          <RestTimer defaultSeconds={settings.restSeconds} voice={settings.voiceCoaching} onChangeDefault={(s) => updateSettings({ restSeconds: s })} />
        </Card>
      </div>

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

      <SOSButton />
      <AssistantDrawer getContext={getContext} onEmergency={() => emergency.openHelp('manual_sos')} />
    </div>
  )
}
