import { Camera, ClipboardList } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Disclaimer from '../components/ui/Disclaimer'
import EmptyState from '../components/ui/EmptyState'
import PageHeader from '../components/ui/PageHeader'

const WILL_INCLUDE = [
  'Rep-by-rep observations from your squat set',
  'A plain-language explanation of each observation',
  'Suggested corrective exercises to practise',
  'A history of past sessions on this device',
]

export default function Results() {
  return (
    <div className="page">
      <PageHeader eyebrow="Results" title="Your movement observations" description="Results only appear after a real assessment." />

      <Card>
        <EmptyState
          icon={ClipboardList}
          title="No results yet"
          message="Session summaries appear on the Camera Assessment page when you finish a squat session. Saving past sessions here comes in a later phase."
          action={
            <Button to="/camera" icon={<Camera size={18} aria-hidden="true" />}>
              Go to camera setup
            </Button>
          }
        />
      </Card>

      <Card title="What a result will include">
        <ul className="bullet-list">
          {WILL_INCLUDE.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Card>

      <Disclaimer compact />
    </div>
  )
}
