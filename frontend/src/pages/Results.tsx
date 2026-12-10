import { useState } from 'react'
import { Camera, ClipboardList, Trash2 } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Disclaimer from '../components/ui/Disclaimer'
import EmptyState from '../components/ui/EmptyState'
import PageHeader from '../components/ui/PageHeader'
import SessionSummaryCard from '../components/squat/SessionSummaryCard'
import { clearLastSession, loadLastSession, type StoredSession } from '../features/session/lastSession'

const WILL_INCLUDE = [
  'What the camera measured: reps, knee angles, depth, trunk lean and tracking quality',
  'Movement feedback from fixed rules, with the measurement behind each observation',
  'Suggested exercises from a curated library, with the reason for each',
  'The experimental model result, shown separately',
]

export default function Results() {
  const [stored, setStored] = useState<StoredSession | null>(() => loadLastSession())

  const clear = () => {
    clearLastSession()
    setStored(null)
  }

  return (
    <div className="page">
      <PageHeader eyebrow="Results" title="Your movement observations" description="Results only appear after a real assessment." />

      {stored ? (
        <Card
          title="Latest session"
          subtitle={`Finished ${new Date(stored.savedAt).toLocaleString()}. Kept only in this browser tab until you close it.`}
          action={
            <Button variant="ghost" icon={<Trash2 size={16} aria-hidden="true" />} onClick={clear}>
              Clear
            </Button>
          }
        >
          <SessionSummaryCard summary={stored.summary} />
        </Card>
      ) : (
        <>
          <Card>
            <EmptyState
              icon={ClipboardList}
              title="No results yet"
              message="Finish a squat session on the Camera Assessment page and its results appear here until you close this tab. Saving a history of past sessions comes in a later phase."
              action={
                <Button to="/camera" icon={<Camera size={18} aria-hidden="true" />}>
                  Go to camera setup
                </Button>
              }
            />
          </Card>

          <Card title="What a result includes">
            <ul className="bullet-list">
              {WILL_INCLUDE.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </Card>
        </>
      )}

      <Disclaimer compact />
    </div>
  )
}
