import { Check, X } from 'lucide-react'
import Card from '../components/ui/Card'
import Disclaimer from '../components/ui/Disclaimer'
import PageHeader from '../components/ui/PageHeader'
import { APP } from '../config/app'

const IS = [
  'A screening aid that observes squat movement through a camera',
  'Educational feedback in plain language',
  'Suggestions for corrective exercises',
]
const IS_NOT = ['A medical device or diagnosis', 'A replacement for a physiotherapist or doctor', 'A treatment plan for pain or injury']

const STACK = [
  { name: 'React + TypeScript', role: 'User interface' },
  { name: 'Vite', role: 'Development server and build' },
  { name: 'MediaPipe Pose Landmarker', role: 'Body joint detection in the browser (live)' },
  { name: 'Squat analysis (TypeScript)', role: 'Rep counting, joint angles and observations (live)' },
  { name: 'Python', role: 'Training our own squat classifier (later)' },
  { name: 'FastAPI', role: 'Backend integration (later)' },
]

export default function About() {
  return (
    <div className="page">
      <PageHeader eyebrow="About MoveGuard" title={APP.name} description={`${APP.tagline}. Built for ${APP.event}: Catching Injuries Before They Happen.`} />

      <div className="grid grid--2">
        <Card title="What it is">
          <ul className="icon-list">
            {IS.map((item) => (
              <li key={item}>
                <Check size={18} className="icon-list__yes" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </Card>
        <Card title="What it is not">
          <ul className="icon-list">
            {IS_NOT.map((item) => (
              <li key={item}>
                <X size={18} className="icon-list__no" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Privacy approach" subtitle="How camera video is handled">
        <p className="body-text">
          Camera video is processed in your browser by MediaPipe and is never uploaded or recorded. The pose model and its
          runtime are served by this app, not by a third-party server. Only analysis outputs would ever leave the device, and
          only once a backend exists.
        </p>
      </Card>

      <Card title="Technology" subtitle="Current status: Phase 3, live squat analysis (no ML classifier yet)">
        <ul className="stack-list">
          {STACK.map((s) => (
            <li key={s.name}>
              <span className="stack-list__name">{s.name}</span>
              <span className="stack-list__role">{s.role}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Disclaimer />
    </div>
  )
}
