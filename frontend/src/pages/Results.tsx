import { useMemo, useState } from 'react'
import { Camera, ClipboardList, Download, Printer, Trash2 } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Disclaimer from '../components/ui/Disclaimer'
import EmptyState from '../components/ui/EmptyState'
import PageHeader from '../components/ui/PageHeader'
import SessionSummaryCard from '../components/squat/SessionSummaryCard'
import { clearLastSession, loadLastSession } from '../features/session/lastSession'
import { clearHistory, deleteHistoryEntry, downloadText, readHistory, sessionToCsv, type HistoryEntry } from '../features/history/history'
import { formatDuration } from '../features/squat/format'

const WILL_INCLUDE = [
  'What the camera measured: reps, knee angles, depth, trunk lean and tracking quality',
  'Movement feedback from fixed rules, with the measurement behind each observation',
  'Suggested exercises from a curated library, with the reason for each',
  'The experimental model result, shown separately',
]

function csvName(e: HistoryEntry) {
  return `moveguard-squat-${e.savedAt.slice(0, 16).replace(/[:T]/g, '-')}.csv`
}

export default function Results() {
  const [history, setHistory] = useState<HistoryEntry[]>(() => readHistory())
  // The tab's last session (sessionStorage) is shown if it is not already in the history list.
  const [tabSession] = useState(() => loadLastSession())
  const entries = useMemo(() => {
    if (!tabSession || history.some((h) => Math.abs(new Date(h.savedAt).getTime() - new Date(tabSession.savedAt).getTime()) < 2000)) return history
    return [{ id: 'tab', savedAt: tabSession.savedAt, targetReps: null, summary: tabSession.summary }, ...history]
  }, [history, tabSession])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = entries.find((e) => e.id === selectedId) ?? entries[0] ?? null

  const remove = (id: string) => {
    if (id === 'tab') clearLastSession()
    else deleteHistoryEntry(id)
    setHistory(readHistory())
    if (selectedId === id) setSelectedId(null)
  }

  const clearAll = () => {
    if (!window.confirm('Delete all saved workout sessions from this device? This cannot be undone.')) return
    clearHistory()
    clearLastSession()
    setHistory([])
    setSelectedId(null)
  }

  return (
    <div className="page">
      <PageHeader eyebrow="Results & History" title="Your movement observations" description="Results only appear after a real assessment. Sessions are saved on this device only." />

      {selected ? (
        <>
          <Card
            title={`Session of ${new Date(selected.savedAt).toLocaleString()}`}
            subtitle={`${selected.summary.view === 'front' ? 'Front' : 'Side'} view · ${selected.summary.reps} reps${selected.targetReps ? ` of ${selected.targetReps} target` : ''} · ${formatDuration(selected.summary.durationMs)}`}
            action={
              <div className="em-row no-print">
                <Button variant="secondary" icon={<Download size={16} aria-hidden="true" />} onClick={() => downloadText(csvName(selected), sessionToCsv(selected))}>
                  CSV
                </Button>
                <Button variant="secondary" icon={<Printer size={16} aria-hidden="true" />} onClick={() => window.print()}>
                  Print / PDF
                </Button>
              </div>
            }
          >
            <SessionSummaryCard summary={selected.summary} />
          </Card>

          <Card
            title="Workout history"
            subtitle={`${entries.length} session${entries.length === 1 ? '' : 's'} on this device (up to 30 kept). Only measurements are stored, never video.`}
            className="no-print"
            action={
              <Button variant="secondary" icon={<Trash2 size={16} aria-hidden="true" />} onClick={clearAll}>
                Delete all
              </Button>
            }
          >
            <ul className="history-list">
              {entries.map((e) => (
                <li key={e.id} className={`history-item ${e.id === selected.id ? 'history-item--active' : ''}`}>
                  <button type="button" className="history-item__main btn--reset" onClick={() => setSelectedId(e.id)} aria-current={e.id === selected.id}>
                    <span className="history-item__title">
                      {new Date(e.savedAt).toLocaleDateString()} {new Date(e.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="metric__note">
                      {e.summary.reps} rep{e.summary.reps === 1 ? '' : 's'} · {e.summary.view} view · {formatDuration(e.summary.durationMs)} · {Math.round(e.summary.trackedShare * 100)}% tracked
                      {e.id === 'tab' ? ' · not saved to history' : ''}
                    </span>
                  </button>
                  <button type="button" className="icon-btn" onClick={() => remove(e.id)} aria-label={`Delete session of ${new Date(e.savedAt).toLocaleString()}`}>
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </>
      ) : (
        <>
          <Card>
            <EmptyState
              icon={ClipboardList}
              title="No results yet"
              message="Finish a squat session on the Camera Assessment page and its results are saved here, on this device."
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
