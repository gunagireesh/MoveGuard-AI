import { Activity, Calendar, Camera, ClipboardList, Eye, Repeat } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Disclaimer from '../components/ui/Disclaimer'
import StatCard from '../components/ui/StatCard'
import TrendChartPlaceholder from '../components/ui/TrendChartPlaceholder'
import ReadinessChecklist from '../components/ReadinessChecklist'
import { APP } from '../config/app'

const STEPS = [
  { title: 'Set up the camera', detail: 'Place your phone or laptop so your whole body is visible from one view.' },
  { title: 'Perform squats', detail: 'Do a short set of bodyweight squats at a steady pace.' },
  { title: 'Review observations', detail: 'See what was noticed per rep, explained in plain language.' },
  { title: 'Try corrective drills', detail: 'Get suggested exercises to practise better movement.' },
]

export default function Dashboard() {
  return (
    <div className="page">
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
        <StatCard label="Assessments" hint="No assessments recorded yet" icon={ClipboardList} />
        <StatCard label="Reps reviewed" hint="Counted live on the Camera page" icon={Repeat} accent="blue" />
        <StatCard label="Observations" hint="Shown after your first session" icon={Eye} />
        <StatCard label="Last session" hint="No sessions yet" icon={Calendar} accent="blue" />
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
