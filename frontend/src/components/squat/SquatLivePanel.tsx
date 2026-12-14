import { Play, Square } from 'lucide-react'
import Button from '../ui/Button'
import StatusBadge from '../ui/StatusBadge'
import type { CameraView } from '../../features/pose/landmarks'
import type { LiveSnapshot } from '../../features/squat/analyzer'
import { PHASE_LABEL, QUALITY_LABEL, formatAngle, formatDuration, formatPercent } from '../../features/squat/format'

interface Props {
  view: CameraView
  running: boolean
  live: LiveSnapshot | null
  /** Camera is live and the model is ready. */
  canStart: boolean
  bodyFull: boolean
  onStart: () => void
  onFinish: () => void
  /** Target repetitions for this set (optional). */
  targetReps?: number | null
  /** Analysis paused for a safety check-in. */
  paused?: boolean
}

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="metric">
      <p className="metric__label">{label}</p>
      <p className="metric__value">{value}</p>
      {note && <p className="metric__note">{note}</p>}
    </div>
  )
}

/** Live squat dashboard. Every number comes from the current session's real landmarks; "—" means not measured. */
export default function SquatLivePanel({ view, running, live, canStart, bodyFull, onStart, onFinish, targetReps = null, paused = false }: Props) {
  if (!running || !live) {
    return (
      <div className="squat-start">
        <p className="body-text">
          {view === 'front'
            ? 'Front view measures knee alignment and left/right symmetry. Face the camera.'
            : 'Side view measures depth, knee and hip angles, trunk lean and heels for the side nearest the camera. Stand side-on.'}{' '}
          Start from standing, do your squats at a steady pace, then press Finish.
        </p>
        <Button onClick={onStart} disabled={!canStart} icon={<Play size={18} aria-hidden="true" />}>
          Start squat session
        </Button>
        <p className="metric__note">
          {!canStart ? 'Start the camera first.' : bodyFull ? 'Full body visible. Ready.' : 'Tip: wait for "Full body visible" before starting.'}
        </p>
      </div>
    )
  }

  const kneeNote = view === 'front' ? '2D front-plane angle, not true knee bend' : undefined
  const farSide = (side: 'left' | 'right') => (view === 'side' && live.nearSide && live.nearSide !== side ? 'Far side: not measured in side view' : kneeNote)
  const qualityStatus = live.quality === 'good' ? 'ready' : live.quality === 'none' ? 'blocked' : 'warning'
  const obs = live.lastRep?.observations ?? []

  return (
    <div className="squat-live">
      <div className="metric-grid">
        <Metric
          label="Repetitions"
          value={targetReps ? `${live.reps} / ${targetReps}` : String(live.reps)}
          note={[targetReps ? (live.reps >= targetReps ? 'Target reached' : `${targetReps - live.reps} to go`) : null, live.shallowAttempts > 0 ? `${live.shallowAttempts} too shallow to count` : null].filter(Boolean).join(' · ') || undefined}
        />
        <Metric label="Movement phase" value={PHASE_LABEL[live.phase]} note={live.depth !== null ? `Hip lowered ${formatPercent(live.depth)}` : undefined} />
        <Metric label="Left knee angle" value={formatAngle(live.kneeAngle.left)} note={farSide('left')} />
        <Metric label="Right knee angle" value={formatAngle(live.kneeAngle.right)} note={farSide('right')} />
        {view === 'side' && <Metric label="Hip angle" value={formatAngle(live.hipAngle)} note={live.nearSide ? `${live.nearSide} side` : undefined} />}
        {view === 'side' && <Metric label="Trunk lean" value={formatAngle(live.trunkLean)} note="from vertical" />}
        <Metric label="Session time" value={formatDuration(live.elapsedMs)} />
        <div className="metric">
          <p className="metric__label">Tracking quality</p>
          <StatusBadge status={qualityStatus} label={QUALITY_LABEL[live.quality]} />
          <p className="metric__note">{formatPercent(live.trackedShare)} of the session tracked</p>
        </div>
      </div>

      {paused && (
        <p className="squat-live__warning" role="status">
          Paused for a safety check-in. Measurements resume when you answer &quot;I&apos;m okay&quot;.
        </p>
      )}

      {targetReps !== null && live.reps >= targetReps && (
        <p className="squat-live__done" role="status">
          You reached your target of {targetReps} reps. Finish the session and take a rest.
        </p>
      )}

      {live.qualityIssues.length > 0 && (
        <p className="squat-live__warning" role="status">
          {live.qualityIssues.join(' · ')}. Measurements pause until tracking is good again.
        </p>
      )}

      <div className="squat-live__obs">
        <p className="metric__label">Observations from the last rep</p>
        {!live.lastRep ? (
          <p className="metric__note">Shown after your first counted rep.</p>
        ) : obs.length === 0 ? (
          <p className="metric__note">Rep {live.lastRep.index}: nothing stood out from what this view can measure.</p>
        ) : (
          <ul className="obs-list">
            {obs.map((o) => (
              <li key={o.id}>
                <span>{o.text}</span>
                <span className="obs-list__detail">{o.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Button variant="secondary" onClick={onFinish} icon={<Square size={16} aria-hidden="true" />}>
        Finish session
      </Button>
    </div>
  )
}
