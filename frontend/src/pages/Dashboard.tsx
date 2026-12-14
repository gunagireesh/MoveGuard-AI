import { useState } from 'react'
import { Activity, Calendar, Camera, ClipboardList, Eye, Repeat } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Disclaimer from '../components/ui/Disclaimer'
import StatCard from '../components/ui/StatCard'
import TrendChartPlaceholder from '../components/ui/TrendChartPlaceholder'
import ReadinessChecklist from '../components/ReadinessChecklist'
import { APP } from '../config/app'
import { readHistory } from '../features/history/history'
import { updateProfile, useProfile } from '../features/profile/profileStore'

const STEPS = [
  { title: 'Set up the camera', detail: 'Place your phone or laptop so your whole body is visible from one view.' },
  { title: 'Perform squats', detail: 'Do a short set of bodyweight squats at a steady pace.' },
  { title: 'Review observations', detail: 'See what was noticed per rep, explained in plain language.' },
  { title: 'Try corrective drills', detail: 'Get suggested exercises to practise better movement.' },
]

function Onboarding() {
  const done = () => updateProfile((p) => ({ ...p, onboardingDone: true }))
  return (
    <Card title="Welcome to MoveGuard AI" subtitle="Three quick things before your first workout" className="onboarding">
      <div className="onboarding__steps">
        <div className="onboarding__step">
          <p className="onboarding__step-title">1. Place your camera</p>
          <p className="steps__detail">Put the phone or laptop about hip height, 2 to 3 m away, so your whole body (head to feet) is visible. Front view for knee alignment, Side view for depth.</p>
        </div>
        <div className="onboarding__step">
          <p className="onboarding__step-title">2. Set up safety (optional)</p>
          <p className="steps__detail">Add an emergency contact and choose what MoveGuard may share. During a workout the red SOS button opens one-tap calling for 112 and 108.</p>
          <Button to="/safety" variant="secondary">
            Safety &amp; Settings
          </Button>
        </div>
        <div className="onboarding__step">
          <p className="onboarding__step-title">3. Ask the coach</p>
          <p className="steps__detail">The exercise assistant answers technique, rest and warm-up questions, and can read your live reps and angles. It is not a doctor.</p>
        </div>
      </div>
      <div className="em-row">
        <Button to="/camera" icon={<Camera size={18} aria-hidden="true" />}>
          Start body tracking
        </Button>
        <Button variant="secondary" onClick={done}>
          Got it, hide this
        </Button>
      </div>
    </Card>
  )
}

export default function Dashboard() {
  const profile = useProfile()
  const [history] = useState(() => readHistory())
  const last = history[0]
  const totalReps = history.reduce((n, h) => n + h.summary.reps, 0)
  const obsCount = history.reduce((n, h) => n + h.summary.deviations.length, 0)

  return (
    <div className="page">
      {!profile.onboardingDone && <Onboarding />}

      <section className="hero">
        <div className="hero__content">
          <p className="eyebrow eyebrow--light">{APP.event}</p>
          <h1 className="hero__title">Catch risky squat patterns before they become habits.</h1>
          <p className="hero__text">
            MoveGuard AI uses a phone or laptop camera to observe your squat, point out movement patterns worth attention,
            and suggest corrective exercises.
          </p>
          <div className="hero__actions">
            <Button to="/camera" icon={<Camera size={18} aria-hidden="true" />}>
              Start body tracking
            </Button>
            <Button to="/analysis" variant="ghost">
              What we look at
            </Button>
          </div>
        </div>
        <div className="hero__panel" aria-hidden="true">
          <div className="hero__ring">
            <Activity size={40} />
          </div>
          <p className="hero__panel-label">{APP.phase}</p>
        </div>
      </section>

      <div className="stat-grid">
        <StatCard label="Assessments" value={history.length || undefined} hint={history.length ? 'Saved sessions on this device' : 'No assessments recorded yet'} icon={ClipboardList} />
        <StatCard label="Reps reviewed" value={history.length ? totalReps : undefined} hint="Counted live on the Camera page" icon={Repeat} accent="blue" />
        <StatCard label="Observations" value={history.length ? obsCount : undefined} hint={history.length ? 'Distinct observations across sessions' : 'Shown after your first session'} icon={Eye} />
        <StatCard
          label="Last session"
          value={last ? new Date(last.savedAt).toLocaleDateString() : undefined}
          hint={last ? `${last.summary.reps} reps, ${last.summary.view} view` : 'No sessions yet'}
          icon={Calendar}
          accent="blue"
        />
      </div>

      <div className="grid grid--2">
        <Card title="Movement trend" subtitle="Per-session summary of your squat observations">
          <TrendChartPlaceholder message="No data yet. Your trend appears here after real assessments." />
        </Card>
        <Card title="Device readiness" subtitle="Live checks of this browser">
          <ReadinessChecklist />
        </Card>
      </div>

      <Card title="How a screening works" subtitle="One exercise (squat), one camera view at a time">
        <ol className="steps">
          {STEPS.map((step, i) => (
            <li key={step.title} className="steps__item">
              <span className="steps__number">{i + 1}</span>
              <div>
                <p className="steps__title">{step.title}</p>
                <p className="steps__detail">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <Disclaimer />
    </div>
  )
}
