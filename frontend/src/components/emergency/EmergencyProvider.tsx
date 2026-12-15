import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { EmergencyCtx, type EmergencyApi, type WorkoutControl } from '../../features/emergency/emergencyContext'
import { formatEventTime, type EmergencyReason } from '../../features/emergency/emergencyMessage'
import { appendEmergencyLog } from '../../features/emergency/emergencyLog'
import { getLocation, type LocationResult } from '../../features/emergency/location'
import { notifyContact, type NotifyOutcome } from '../../features/emergency/notify'
import { recordAlert } from '../../features/emergency/recordAlert'
import { getProfile } from '../../features/profile/profileStore'
import { getBackendStatus } from '../../lib/api'
import EmergencyOverlay from './EmergencyOverlay'

/** Seconds a manual SOS waits before alerting the contact, so an accidental tap can be undone. */
export const SOS_GRACE_SECONDS = 5

export type Screen =
  | { kind: 'idle' }
  | { kind: 'checkin'; detail: string; practice: boolean; startedAt: number; deadline: number; eventTime: string }
  | {
      kind: 'help'
      reason: EmergencyReason
      practice: boolean
      eventTime: string
      autoNotify: 'grace' | 'run' | 'off'
      graceUntil: number
      notifying: boolean
      notify: NotifyOutcome | null
      location: LocationResult | null
      actions: string[]
    }

// One shared audio context. iOS Safari keeps a context "suspended" unless it is resumed during a tap,
// so it is unlocked on the user's first touch; a check-in started later by a timer can then still beep.
let sharedAudio: AudioContext | null = null
function getAudio(): AudioContext | null {
  if (sharedAudio) return sharedAudio
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  sharedAudio = new Ctx()
  return sharedAudio
}
function unlockAudio() {
  try {
    const ctx = getAudio()
    if (ctx && ctx.state === 'suspended') void ctx.resume()
  } catch {
    // audio not available: the screen still works
  }
}

function beep() {
  try {
    const ctx = getAudio()
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = 880
      gain.gain.value = 0.15
      osc.connect(gain).connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + 0.18)
    }
  } catch {
    // audio blocked: the screen is still shown
  }
  try {
    navigator.vibrate?.(200)
  } catch {
    // ignore
  }
}

export default function EmergencyProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    window.addEventListener('pointerdown', unlockAudio, { passive: true })
    window.addEventListener('keydown', unlockAudio)
    return () => {
      window.removeEventListener('pointerdown', unlockAudio)
      window.removeEventListener('keydown', unlockAudio)
    }
  }, [])
  const [screen, setScreen] = useState<Screen>({ kind: 'idle' })
  const [now, setNow] = useState(() => Date.now())
  const workout = useRef<WorkoutControl | null>(null)
  const screenRef = useRef(screen)
  useLayoutEffect(() => {
    screenRef.current = screen
  }, [screen])

  const addAction = useCallback((a: string) => {
    setScreen((s) => (s.kind === 'help' ? { ...s, actions: [...s.actions, a] } : s))
  }, [])

  const notifyLock = useRef(false)
  const runNotify = useCallback(async (job: { reason: EmergencyReason; eventTime: string; practice: boolean }) => {
    if (notifyLock.current) return
    notifyLock.current = true
    setScreen((x) => (x.kind === 'help' ? { ...x, notifying: true, autoNotify: 'off' } : x))
    try {
      const profile = getProfile()
      const location = profile.contact && profile.consents.contactInEmergency ? await getLocation(profile.consents.shareLocation) : null
      const backend = await getBackendStatus(true)
      const outcome = await notifyContact({ profile, reason: job.reason, eventTime: job.eventTime, location: location ?? { status: 'not-consented' }, backend, practice: job.practice })
      if (!job.practice && profile.contact) void recordAlert(outcome, job.reason, profile.contact.phone)
      setScreen((x) =>
        x.kind === 'help'
          ? { ...x, notifying: false, notify: outcome, location, actions: [...x.actions, `Contact alert: ${outcome.message}${outcome.reason ? ` (${outcome.reason})` : ''}`] }
          : x,
      )
    } finally {
      notifyLock.current = false
    }
  }, [])

  const notifyNow = useCallback(() => {
    const s = screenRef.current
    if (s.kind === 'help' && !s.notifying) void runNotify({ reason: s.reason, eventTime: s.eventTime, practice: s.practice })
  }, [runNotify])

  const openHelp = useCallback((reason: EmergencyReason, opts: { practice?: boolean; eventTime?: string; prior?: string[] } = {}) => {
    const profile = getProfile()
    const practice = opts.practice ?? false
    const hadWorkout = !practice && workout.current !== null
    if (hadWorkout) workout.current?.stop()
    const canNotify = profile.contact !== null && profile.consents.contactInEmergency
    let autoNotify: 'grace' | 'run' | 'off' = 'off'
    if (canNotify) {
      if (reason === 'manual_sos' || reason === 'discomfort_report') autoNotify = 'grace'
      else if (reason === 'user_requested_help') autoNotify = 'run'
      else autoNotify = profile.consents.autoNotifyOnNoResponse ? 'run' : 'off'
    }
    const eventTime = opts.eventTime ?? formatEventTime(new Date())
    const actions = [...(opts.prior ?? []), ...(practice ? ['Practice run: nothing is sent and no workout is stopped'] : hadWorkout ? ['Workout stopped (if one was running)'] : []), 'Emergency screen opened']
    if (!canNotify) actions.push(profile.contact ? 'Contact not alerted: you have not allowed contact notification' : 'Contact not alerted: no emergency contact saved')
    else if (autoNotify === 'off') actions.push('Contact not alerted automatically: automatic alerts on no response are off in Safety settings')
    setScreen({
      kind: 'help',
      reason,
      practice,
      eventTime,
      autoNotify,
      graceUntil: Date.now() + SOS_GRACE_SECONDS * 1000,
      notifying: false,
      notify: null,
      location: null,
      actions,
    })
    if (autoNotify === 'run') void runNotify({ reason, eventTime, practice })
  }, [runNotify])

  const startCheckIn = useCallback((detail: string, opts: { practice?: boolean } = {}) => {
    if (screenRef.current.kind !== 'idle') return
    const practice = opts.practice ?? false
    if (!practice) workout.current?.pause()
    const seconds = getProfile().settings.checkInSeconds
    const t = Date.now()
    setScreen({ kind: 'checkin', detail, practice, startedAt: t, deadline: t + seconds * 1000, eventTime: formatEventTime(new Date(t)) })
  }, [])

  // One clock drives the check-in countdown (timeout = no answer) and the SOS grace period.
  const ticking = screen.kind === 'checkin' || (screen.kind === 'help' && screen.autoNotify === 'grace')
  useEffect(() => {
    if (!ticking) return
    const id = window.setInterval(() => {
      const t = Date.now()
      setNow(t)
      const s = screenRef.current
      if (s.kind === 'checkin' && t >= s.deadline) {
        openHelp('no_response', { practice: s.practice, eventTime: s.eventTime, prior: [`No answer to the check-in within ${Math.round((s.deadline - s.startedAt) / 1000)} s`] })
      } else if (s.kind === 'help' && s.autoNotify === 'grace' && t >= s.graceUntil && !s.notifying) {
        void runNotify({ reason: s.reason, eventTime: s.eventTime, practice: s.practice })
      }
    }, 250)
    return () => window.clearInterval(id)
  }, [ticking, openHelp, runNotify])

  // Beep every 2 s during the check-in.
  useEffect(() => {
    if (screen.kind !== 'checkin') return
    beep()
    const id = window.setInterval(beep, 2000)
    return () => window.clearInterval(id)
  }, [screen.kind])

  const imOkay = useCallback(() => {
    const s = screenRef.current
    if (s.kind !== 'checkin') return
    appendEmergencyLog({ at: new Date().toISOString(), trigger: s.practice ? 'practice' : 'possible_distress', outcome: 'False alarm cancelled: the user answered "I\'m okay"', actions: ['Check-in shown', 'User cancelled the alert', 'Nobody was contacted'] })
    if (!s.practice) workout.current?.resume()
    setScreen({ kind: 'idle' })
  }, [])

  const needHelp = useCallback(() => {
    const s = screenRef.current
    if (s.kind !== 'checkin') return
    openHelp('user_requested_help', { practice: s.practice, eventTime: s.eventTime, prior: ['User answered "I need help"'] })
  }, [openHelp])

  const cancelGrace = useCallback(() => {
    setScreen((s) => (s.kind === 'help' && s.autoNotify === 'grace' ? { ...s, autoNotify: 'off', actions: [...s.actions, 'You stopped the automatic contact alert'] } : s))
  }, [])

  const close = useCallback(() => {
    const s = screenRef.current
    if (s.kind === 'help') {
      appendEmergencyLog({
        at: new Date().toISOString(),
        trigger: s.practice ? 'practice' : s.reason === 'manual_sos' ? 'manual_sos' : s.reason === 'discomfort_report' ? 'discomfort_report' : 'possible_distress',
        outcome: s.notify ? s.notify.message : 'Contact was not alerted',
        actions: [...s.actions, 'Emergency screen closed by the user'],
      })
    }
    setScreen({ kind: 'idle' })
  }, [])

  // Development builds only: lets a tester start a REAL (non-practice) check-in without falling,
  // to test the no-response path against the mock SMS server. Not present in production builds.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __moveguardTest?: { startCheckIn: typeof startCheckIn } }
    w.__moveguardTest = { startCheckIn }
    return () => {
      delete w.__moveguardTest
    }
  }, [startCheckIn])

  const registerWorkout = useCallback((ctrl: WorkoutControl | null) => {
    workout.current = ctrl
  }, [])

  const api = useMemo<EmergencyApi>(
    () => ({ startCheckIn, openHelp: (r, o) => openHelp(r, o), registerWorkout, active: screen.kind !== 'idle' }),
    [startCheckIn, openHelp, registerWorkout, screen.kind],
  )

  return (
    <EmergencyCtx.Provider value={api}>
      {children}
      {screen.kind !== 'idle' && (
        <EmergencyOverlay
          screen={screen}
          now={now}
          onOkay={imOkay}
          onNeedHelp={needHelp}
          onNotify={notifyNow}
          onCancelGrace={cancelGrace}
          onAction={addAction}
          onClose={close}
        />
      )}
    </EmergencyCtx.Provider>
  )
}
