import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, HandHelping, Mic, Pause, Play, Square, SwitchCamera, Volume2 } from 'lucide-react'
import AssistantDrawer from '../../components/assistant/AssistantDrawer'
import AssistDialog from '../../components/assist/AssistDialog'
import CameraViewport from '../../components/camera/CameraViewport'
import SOSButton from '../../components/emergency/SOSButton'
import VoiceSettings from '../../components/settings/VoiceSettings'
import Button from '../../components/ui/Button'
import Choice from '../../components/ui/Choice'
import Dialog from '../../components/ui/Dialog'
import Switch from '../../components/ui/Switch'
import RestTimer from '../../components/workout/RestTimer'
import { ConsistencyBox, MainNumbers, Observations } from '../../components/workout/WorkoutSummary'
import { usePerson } from '../../features/account/personStore'
import { HelpGesture } from '../../features/assist/gesture'
import { contextFromLive, contextFromSummary, emptyContext } from '../../features/assistant/context'
import { contextFromSnapshot, contextFromWorkout } from '../../features/assistant/otherExercises'
import { DistressDetector } from '../../features/emergency/distressDetector'
import { useEmergency } from '../../features/emergency/emergencyContext'
import { YOGA_VIEW } from '../../features/exercises/holds'
import { getExercise } from '../../features/exercises/registry'
import { YOGA_POSES, type ExerciseDef, type YogaPose } from '../../features/exercises/types'
import type { CameraView } from '../../features/pose/landmarks'
import { getProfile, LIMITS, updateSettings, useProfile, type TargetDepth } from '../../features/profile/profileStore'
import type { Command } from '../../features/voice/commands'
import { VoiceGuide } from '../../features/voice/guide'
import CoachBar from '../../components/voice/CoachBar'
import { coach, PRIORITY, priorityForKey } from '../../features/voice/coach'
import { FramingGuide } from '../../features/voice/framing'
import { Milestones } from '../../features/voice/milestones'
import { workouts } from '../../features/workouts/store'
import { metricText } from '../../features/workouts/format'
import { lastWeek, totals } from '../../features/workouts/stats'
import type { WorkoutRecord } from '../../features/workouts/types'
import { useCamera } from '../../hooks/useCamera'
import { usePoseTracking, type PoseFrame } from '../../hooks/usePoseTracking'
import { useVoiceCommands } from '../../hooks/useVoiceCommands'
import { useWorkout, type Finished } from '../../hooks/useWorkout'
import { useWakeLock } from '../../hooks/useWakeLock'
import { newId } from '../../lib/ids'
import { clock, spokenTime, t as tNow, useT, type Key } from '../../i18n'

export default function WorkoutSession() {
  const { exercise = '' } = useParams()
  const def = getExercise(exercise)
  // A new key per exercise gives every exercise a clean start.
  return def ? <Session key={def.id} def={def} /> : <Navigate to="/workout" replace />
}

type Asking = null | 'stop' | 'gesture' | 'assist-button' | 'assist-gesture' | 'assist-voice'

function Session({ def }: { def: ExerciseDef }) {
  const t = useT()
  const navigate = useNavigate()
  const { settings } = useProfile()
  const emergency = useEmergency()
  const [params, setParams] = useSearchParams()
  const pose: YogaPose | null = def.id === 'yoga' ? (YOGA_POSES.find((p) => p === params.get('pose')) ?? 'mountain') : null
  const [chosenView, setView] = useState<CameraView>(def.views[0])
  const view = pose ? YOGA_VIEW[pose] : chosenView

  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [mirrorOverride, setMirror] = useState<boolean | null>(null)
  const [asking, setAsking] = useState<Asking>(null)
  const [gesture, setGesture] = useState(0)
  const camera = useCamera()
  const mirrored = mirrorOverride ?? camera.facingMode !== 'environment'
  const workout = useWorkout(def.id, view, pose)
  const { state, live, elapsedMs, finished, handleFrame, start: begin, pause, resume, finish } = workout
  const busy = state !== 'idle'
  useWakeLock(camera.status === 'live')

  // ---------------------------------------------------------------- extra checks on the same landmarks
  const distress = useRef(new DistressDetector())
  const helpGesture = useRef(new HelpGesture())
  const checks = useRef({ distress: false, gesture: false, startCheckIn: emergency.startCheckIn, onGesture: () => {} })
  const { active: emergencyOpen, startCheckIn } = emergency
  const watching = state === 'running' && !emergencyOpen && asking === null
  // Raised arms are part of many yoga poses, so the gesture is off there.
  const gestureOn = watching && settings.gestureHelp && def.id !== 'yoga'
  useEffect(() => {
    checks.current = {
      distress: watching && def.fallCheck && settings.distressDetection,
      gesture: gestureOn,
      startCheckIn,
      onGesture: () => {
        pause()
        setAsking('gesture')
        coach.announce({ key: 'as.gestureAsk' }, PRIORITY.emergency, { force: true })
      },
    }
    if (!gestureOn) helpGesture.current.reset()
  }, [watching, gestureOn, def.fallCheck, settings.distressDetection, startCheckIn, pause])

  const onFrame = useCallback(
    (f: PoseFrame) => {
      handleFrame(f)
      if (def.id === 'squat') {
        // Camera-position guidance for squats (the squat body check). Speaks until the position is good.
        const advice = framing.current.observe({ landmarks: f.landmarks, view, mirrored, t: f.timestamp })
        if (advice) coach.announce({ key: `coach.${advice}` }, PRIORITY.camera)
      }
      const c = checks.current
      if (c.distress) {
        const ev = distress.current.push(f.landmarks, f.timestamp, f.width, f.height)
        if (ev) c.startCheckIn(ev.detail)
      }
      if (c.gesture) {
        const share = helpGesture.current.push(f.landmarks, f.timestamp)
        setGesture(share === 1 ? 0 : Math.ceil(share * 10) / 10)
        if (share === 1) c.onGesture()
      }
    },
    [handleFrame, def.id, view, mirrored],
  )
  const tracking = usePoseTracking({ videoRef, canvasRef, active: camera.status === 'live' && camera.stream !== null, view, onFrame })
  const ready = camera.status === 'live' && tracking.modelStatus === 'ready'

  // ---------------------------------------------------------------- start and stop
  const openCamera = (deviceId?: string) => {
    void tracking.ensureModel() // load the model while the user answers the permission prompt
    void camera.start(deviceId)
  }
  const guide = useRef(new VoiceGuide(0))
  const milestones = useRef<Milestones | null>(null)
  const framing = useRef(new FramingGuide())
  const instruct = useCallback(() => coach.announce({ key: `how.${def.id}` }, PRIORITY.correction, { force: true }), [def.id])
  const startWorkout = () => {
    if (!ready || busy) return
    distress.current.reset()
    helpGesture.current.reset()
    guide.current = new VoiceGuide(def.mode === 'reps' ? settings.targetReps : 0)
    milestones.current = def.mode === 'reps' ? new Milestones(settings.targetReps) : null
    begin()
    if (settings.voiceCoaching && settings.voiceCorrections) instruct()
  }
  const end = useCallback(() => {
    setAsking(null)
    coach.stop()
    const f = finish()
    if (f && f.saved === 'yes' && getProfile().settings.voiceCoaching) {
      const w = f.workout
      const time = spokenTime(tNow, w.holdMs ?? w.durationMs)
      if (w.holdMs !== null) coach.announce({ key: 'w.summaryHold', vars: { time } }, PRIORITY.milestone, { force: true })
      else if (w.reps) coach.announce({ key: 'w.summaryReps', vars: { n: w.reps, time } }, PRIORITY.milestone, { force: true })
      else coach.announce({ key: 'w.summaryTime', vars: { time } }, PRIORITY.milestone, { force: true })
    }
  }, [finish])

  // The emergency screen can pause, resume or stop this workout.
  const { registerWorkout } = emergency
  useEffect(() => {
    registerWorkout({ pause, resume, stop: () => void finish() })
    return () => registerWorkout(null)
  }, [registerWorkout, pause, resume, finish])
  // If the camera stops or fails, the workout ends with what was measured so far.
  useEffect(() => {
    if (!busy || ready) return
    const id = window.setTimeout(end, 0)
    return () => window.clearTimeout(id)
  }, [busy, ready, end])
  useEffect(() => () => coach.stop(), [])

  // ---------------------------------------------------------------- voice
  useEffect(() => {
    if (state !== 'running' || !live) return
    const m = milestones.current
    if (m) {
      const key = m.onReps(live.reps, live.cues.length === 0)
      if (key) coach.announce({ key }, PRIORITY.milestone)
    }
    if (!settings.voiceCoaching) return
    const u = guide.current.next(live, def.mode, elapsedMs, performance.now(), settings.voiceCorrections)
    // The target message comes from the milestones above, so the guide's own one is skipped.
    if (!u || ('key' in u && u.key === 'w.targetReached')) return
    if ('text' in u) coach.announce({ text: u.text }, PRIORITY.encouragement)
    else coach.announce({ key: u.key, vars: u.vars }, priorityForKey(u.key))
  }, [live, state, elapsedMs, def.mode, settings.voiceCoaching, settings.voiceCorrections])

  // Speech stops when the page is hidden (phone locked, another app opened).
  useEffect(() => {
    const hide = () => {
      if (document.hidden) coach.stop()
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])

  const askStop = (spoken = false) => {
    pause()
    setAsking('stop')
    if (spoken) coach.announce({ key: 'v.sayYes' }, PRIORITY.correction, { force: true })
  }
  const keepGoing = () => {
    setAsking(null)
    resume()
  }
  const openAssist = (how: Asking) => {
    pause()
    setAsking(how)
  }
  const onCommand = (c: Command) => {
    if (emergencyOpen) return
    if (asking === 'stop') {
      if (c === 'yes' || c === 'stop') end()
      else if (c === 'no' || c === 'resume') keepGoing()
      return
    }
    if (asking === 'gesture') {
      if (c === 'yes' || c === 'help') setAsking('assist-gesture')
      else if (c === 'no' || c === 'resume') keepGoing()
      return
    }
    if (asking) return
    if (c === 'start') startWorkout()
    else if (c === 'pause') pause()
    else if (c === 'resume') resume()
    else if (c === 'stop' && busy) askStop(true)
    else if (c === 'repeat') instruct()
    else if (c === 'help') openAssist('assist-voice')
    else if (c === 'progress') coach.announce({ key: 'v.progress', vars: { ...totals(lastWeek(workouts.all())) } }, PRIORITY.encouragement, { force: true })
    else if (c === 'library' && !busy) void navigate('/library')
  }
  const commands = useVoiceCommands(settings.voiceCommands, onCommand)
  // ---------------------------------------------------------------- assistant context
  const latest = useRef({ live, elapsedMs, finished })
  useEffect(() => {
    latest.current = { live, elapsedMs, finished }
  })
  const getContext = useCallback(() => {
    const { targetReps, targetDepth } = getProfile().settings
    const { live: l, elapsedMs: e, finished: f } = latest.current
    if (l) return l.squat ? contextFromLive(l.squat, targetReps, targetDepth) : contextFromSnapshot(def, l, e, targetReps)
    if (f) return f.workout.squat ? contextFromSummary(f.workout.squat, targetReps, targetDepth) : contextFromWorkout(f.workout, def.limits)
    return { ...emptyContext(targetReps, targetDepth), ...(def.id === 'squat' ? {} : { exercise: t(`ex.${def.id}`) }) }
  }, [def, t])

  // ---------------------------------------------------------------- screen
  const name = pose ? t(`pose.${pose}`) : t(`ex.${def.id}`)
  const main = live ? (def.mode === 'reps' ? String(live.reps) : clock(def.mode === 'hold' ? (live.holdMs ?? 0) : elapsedMs)) : def.mode === 'reps' ? '0' : '0:00'
  const message = useMessage(live, state === 'running', elapsedMs)
  const tone = message?.key.startsWith('issue') || message?.key.startsWith('miss') ? 'warn' : message?.key.startsWith('cue') ? 'cue' : 'good'
  const tooClose = ready && !busy && tracking.stats?.body.tooClose

  return (
    <div className="page session">
      <header className="session__head">
        <Link to="/workout" className="icon-btn" aria-label={t('c.back')} onClick={(e) => { if (busy) { e.preventDefault(); askStop() } }}>
          <ArrowLeft size={22} />
        </Link>
        <h1>{name}</h1>
        {commands === 'listening' && <span className="pill"><Mic size={16} aria-hidden="true" /> {t('v.listening')}</span>}
      </header>

      <div className="session__grid">
        <div className="session__main">
          <CameraViewport
            videoRef={videoRef} canvasRef={canvasRef} stream={camera.stream} cameraStatus={camera.status} cameraError={camera.error}
            modelStatus={tracking.modelStatus} trackingError={tracking.trackingError} mirrored={mirrored} onStart={() => openCamera()} onRetry={() => openCamera(camera.activeDeviceId)}
          >
            {busy && (
              <div className="counter" data-testid="counter">
                <span className="counter__value">{main}</span>
                <span className="counter__unit">{def.mode === 'reps' ? `/ ${settings.targetReps}` : def.mode === 'hold' ? t('w.hold') : t('w.time')}</span>
                {live?.sideReps && <span className="counter__sides">{t('w.left')} {live.sideReps.left} · {t('w.right')} {live.sideReps.right}</span>}
              </div>
            )}
            {busy && def.mode !== 'time' && <span className="viewport__clock">{clock(elapsedMs)}</span>}
            {gesture > 0 ? (
              <p className="cue cue--gesture" role="status">{t('as.gestureSeen')}<span className="cue__bar" style={{ width: `${gesture * 100}%` }} /></p>
            ) : state === 'paused' ? (
              <p className="cue cue--warn">{t('w.paused')}</p>
            ) : message ? (
              <p className={`cue cue--${tone}`} role="status">{t(message.key)}</p>
            ) : tooClose ? (
              <p className="cue cue--warn">{t('w.stepBack')}</p>
            ) : null}
          </CameraViewport>

          <div className="session__controls">
            {!busy ? (
              ready && (
                <button type="button" className="big-btn big-btn--go" onClick={startWorkout}>
                  <Play size={26} aria-hidden="true" /> {t('w.start')}
                </button>
              )
            ) : (
              <>
                <button type="button" className="big-btn" onClick={state === 'paused' ? resume : pause}>
                  {state === 'paused' ? <Play size={24} aria-hidden="true" /> : <Pause size={24} aria-hidden="true" />} {t(state === 'paused' ? 'w.resume' : 'w.pause')}
                </button>
                <button type="button" className="big-btn big-btn--stop" onClick={() => askStop()}>
                  <Square size={22} aria-hidden="true" /> {t('w.stop')}
                </button>
              </>
            )}
            <button type="button" className="big-btn big-btn--help" onClick={() => openAssist('assist-button')}>
              <HandHelping size={24} aria-hidden="true" /> {t('w.help')}
            </button>
          </div>
        </div>

        <div className="session__side">
          {finished && !busy && <FinishedCard def={def} f={finished} onAgain={startWorkout} canStart={ready} />}
          {!busy && !finished && (
            <section className="card card--light">
              <p className="lead">{t(`how.${def.id}`)}</p>
              {pose && (
                <Choice label={t('w.pose')} value={pose} onChange={(p) => setParams({ pose: p }, { replace: true })} options={YOGA_POSES.map((p) => ({ value: p, label: t(`pose.${p}`) }))} />
              )}
              {!pose && def.views.length > 1 && (
                <>
                  <p className="field__label">{t('w.view')}</p>
                  <Choice label={t('w.view')} value={view} onChange={setView} options={def.views.map((v) => ({ value: v, label: t(`w.${v}`) }))} />
                </>
              )}
              <p className="note">{t('w.setupText')} {t(view === 'front' ? 'w.setupFront' : 'w.setupSide')}</p>
              <Button variant="secondary" icon={<Volume2 size={18} aria-hidden="true" />} onClick={instruct}>{t('w.repeat')}</Button>
            </section>
          )}
          {busy && live && (
            <details className="card card--light fold">
              <summary>{t('w.more')}</summary>
              <dl className="numbers">
                <div><dt>{t('w.tracked')}</dt><dd>{Math.round(live.trackedShare * 100)} %</dd></div>
                {live.live.map((m) => <div key={m.code}><dt>{t(`metric.${m.code}` as Key)}</dt><dd>{metricText(m)}</dd></div>)}
                {live.miss && <div><dt>{t('w.notCounted')}</dt><dd>{live.miss.n}</dd></div>}
              </dl>
            </details>
          )}
          <CoachBar />
          <details className="card card--light fold">
            <summary>{t('w.settings')}</summary>
            <div className="stack">
              {def.mode === 'reps' && (
                <label className="field">
                  <span className="field__label">{t('w.target')} ({t('c.reps')})</span>
                  <input className="input" type="number" inputMode="numeric" min={LIMITS.targetReps[0]} max={LIMITS.targetReps[1]} value={settings.targetReps} onChange={(e) => updateSettings({ targetReps: Number(e.target.value) })} />
                </label>
              )}
              {def.id === 'squat' && (
                <label className="field">
                  <span className="field__label">{t('w.depth')} ({t('w.side')})</span>
                  <select className="input" value={settings.targetDepth} onChange={(e) => updateSettings({ targetDepth: e.target.value as TargetDepth })}>
                    <option value="any">{t('w.d.any')}</option>
                    <option value="near-parallel">{t('w.d.near')}</option>
                    <option value="parallel-or-below">{t('w.d.par')}</option>
                  </select>
                </label>
              )}
              {camera.devices.length > 1 && (
                <label className="field">
                  <span className="field__label"><SwitchCamera size={16} aria-hidden="true" /> {t('w.switch')}</span>
                  <select className="input" value={camera.activeDeviceId ?? ''} disabled={busy} onChange={(e) => { setMirror(null); openCamera(e.target.value) }}>
                    {camera.devices.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
                  </select>
                </label>
              )}
              <Switch label={t('w.mirror')} checked={mirrored} onChange={setMirror} />
              {def.fallCheck && <Switch label={t('sf.fall')} hint={t('sf.fallHint')} checked={settings.distressDetection} onChange={(on) => updateSettings({ distressDetection: on })} />}
              <VoiceSettings />
            </div>
          </details>
          <details className="card card--light fold">
            <summary>{t('w.rest')}</summary>
            <RestTimer defaultSeconds={settings.restSeconds} voice={settings.voiceCoaching} onChangeDefault={(s) => updateSettings({ restSeconds: s })} />
          </details>
          <details className="card card--light fold">
            <summary>{t('w.cameraCan')}</summary>
            <ul className="bullet-list" lang="en">
              {[...def.measures, ...def.limits].map((m) => <li key={m}>{m}</li>)}
            </ul>
            <p className="note">{t('c.disclaimer')}</p>
          </details>
        </div>
      </div>

      {asking === 'stop' && (
        <Dialog title={t('w.stopAsk')} onClose={keepGoing}>
          <div className="stack">
            <button type="button" className="em-btn em-btn--help" onClick={end}>{t('w.stop')}</button>
            <button type="button" className="em-btn em-btn--ok" onClick={keepGoing}>{t('w.keepGoing')}</button>
          </div>
        </Dialog>
      )}
      {asking === 'gesture' && (
        <Dialog title={t('as.gestureAsk')} onClose={keepGoing}>
          <div className="stack">
            <button type="button" className="em-btn em-btn--help" onClick={() => setAsking('assist-gesture')}>{t('as.gestureYes')}</button>
            <button type="button" className="em-btn em-btn--ok" onClick={keepGoing}>{t('as.gestureNo')}</button>
          </div>
        </Dialog>
      )}
      {asking?.startsWith('assist') && (
        <AssistDialog
          via={asking.slice(7) as 'button' | 'gesture' | 'voice'}
          sessionId={!busy && finished?.saved === 'yes' ? finished.workout.id : null}
          workout={busy ? { end, resume } : undefined}
          onClose={() => setAsking(null)}
        />
      )}
      <SOSButton />
      <AssistantDrawer getContext={getContext} onEmergency={() => emergency.openHelp('manual_sos')} />
    </div>
  )
}

/** One message at a time. "Not counted" stays for three seconds, then the current correction. */
function useMessage(live: ReturnType<typeof useWorkout>['live'], running: boolean, elapsedMs: number): { key: Key } | null {
  const [seen, setSeen] = useState({ n: 0, at: -Infinity })
  const n = live?.miss?.n ?? 0
  if (n !== seen.n) setSeen({ n, at: n ? elapsedMs : -Infinity })
  if (!running || !live) return null
  if (live.issue) return { key: `issue.${live.issue}` }
  if (live.miss && elapsedMs - seen.at < 3000) return { key: `miss.${live.miss.code}` }
  if (live.cues[0]) return { key: `cue.${live.cues[0]}` }
  return { key: live.phase === 'ready' || live.phase === 'waiting' ? 'w.ready' : 'w.good' }
}

function FinishedCard({ def, f, onAgain, canStart }: { def: ExerciseDef; f: Finished; onAgain: () => void; canStart: boolean }) {
  const t = useT()
  const { units } = usePerson()
  const [id, setId] = useState(f.workout.id)
  const list = workouts.useItems()
  const w: WorkoutRecord = list.find((i) => i.data.id === id)?.data ?? f.workout
  const [distance, setDistance] = useState('')
  const perUnit = units === 'metric' ? 1000 : 1609.344

  const saveDistance = () => {
    const m = Number(distance.replace(',', '.')) * perUnit
    if (!(m > 0 && m < 500000)) return
    // Stored workouts are never edited, so the workout is replaced by one with the distance.
    const next = { ...w, id: newId(), distanceM: Math.round(m) }
    if (workouts.put(next)) {
      workouts.remove(w.id)
      setId(next.id)
      setDistance('')
    }
  }
  return (
    <section className="card card--light stack" aria-live="polite">
      <h2 className="h2">{t(f.saved === 'yes' ? 'w.saved' : f.saved === 'too-short' ? 'w.notSaved' : 'w.saveFailed')}</h2>
      <MainNumbers w={w} />
      {f.saved === 'yes' && (
        <>
          {def.mode !== 'time' && <ConsistencyBox w={w} />}
          <Observations w={w} />
          {def.id === 'running' &&
            (w.distanceM ? (
              <p>{(w.distanceM / perUnit).toFixed(2)} {units === 'metric' ? 'km' : 'mi'}</p>
            ) : (
              <div className="row row--end">
                <label className="field field--grow">
                  <span className="field__label">{t('w.distance', { unit: units === 'metric' ? 'km' : 'mi' })}</span>
                  <input className="input" inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value)} />
                  <small>{t('w.distanceHint')}</small>
                </label>
                <Button variant="secondary" onClick={saveDistance}>{t('c.save')}</Button>
              </div>
            ))}
        </>
      )}
      <div className="row">
        <Button onClick={onAgain} disabled={!canStart}>{t('w.again')}</Button>
        {f.saved === 'yes' && <Button variant="secondary" to={`/progress/${w.id}`}>{t('w.details')}</Button>}
      </div>
    </section>
  )
}
