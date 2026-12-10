import { Cpu, ScanLine, Sigma, Video, MessageSquareText } from 'lucide-react'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import StatusBadge from '../components/ui/StatusBadge'
import Disclaimer from '../components/ui/Disclaimer'

const OBSERVATIONS = [
  { name: 'Squat depth', view: 'Side', what: 'How low the hips travel relative to the knees.' },
  { name: 'Knee alignment', view: 'Front', what: 'Whether the knees drift inward over the feet.' },
  { name: 'Trunk lean', view: 'Side', what: 'How far the torso tips forward during the squat.' },
  { name: 'Heel contact', view: 'Side', what: 'Whether the heels lift off the floor (only when heel and toe points are clearly visible).' },
  { name: 'Left–right balance', view: 'Front', what: 'Whether one side moves differently from the other.' },
]

const PIPELINE = [
  { icon: Video, title: 'Camera', detail: 'Live video from your phone or laptop, kept in the browser.' },
  { icon: ScanLine, title: 'Pose landmarks', detail: 'MediaPipe finds body joints in each frame.' },
  { icon: Sigma, title: 'Joint angles', detail: 'Angles are measured and split into individual reps.' },
  { icon: Cpu, title: 'Classifier (later)', detail: 'Our own Python-trained model will review each rep.' },
  { icon: MessageSquareText, title: 'Feedback', detail: 'Plain-language observations and corrective drills.' },
]

export default function MovementAnalysis() {
  return (
    <div className="page">
      <PageHeader
        eyebrow="Movement Analysis"
        title="What MoveGuard looks at"
        description="The squat checks MoveGuard measures from live camera landmarks. Each check only runs in the camera view that can measure it."
      />

      <Card title="Squat observations" subtitle="Each check needs a specific camera view">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Observation</th>
                <th scope="col">Camera view</th>
                <th scope="col">What it describes</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {OBSERVATIONS.map((o) => (
                <tr key={o.name}>
                  <td className="table__strong">{o.name}</td>
                  <td>
                    <span className="tag">{o.view}</span>
                  </td>
                  <td>{o.what}</td>
                  <td>
                    <StatusBadge status="ready" label="Live" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Analysis pipeline" subtitle="How a rep will move from camera to feedback">
        <ol className="pipeline">
          {PIPELINE.map(({ icon: Icon, title, detail }) => (
            <li key={title} className="pipeline__step">
              <div className="pipeline__icon">
                <Icon size={20} aria-hidden="true" />
              </div>
              <p className="pipeline__title">{title}</p>
              <p className="pipeline__detail">{detail}</p>
            </li>
          ))}
        </ol>
      </Card>

      <Disclaimer compact />
    </div>
  )
}
