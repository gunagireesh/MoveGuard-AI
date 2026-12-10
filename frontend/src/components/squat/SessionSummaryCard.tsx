import type { SessionSummary } from '../../features/squat/analyzer'
import { formatAngle, formatDuration, formatPercent } from '../../features/squat/format'
import FormModelCard from './FormModelCard'

const DEPTH_LABEL = {
  'parallel-or-below': 'Hips at or below knee height',
  'near-parallel': 'Near parallel (knee angle 100° or less)',
  'above-parallel': 'Above parallel',
} as const

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="summary-row">
      <span className="summary-row__label">{label}</span>
      <span className="summary-row__value">{value}</span>
    </div>
  )
}

/** End-of-session summary built only from the reps that were actually counted. */
export default function SessionSummaryCard({ summary: s }: { summary: SessionSummary }) {
  const front = s.view === 'front'
  const kneeLabel = front ? 'Average knee angle at the bottom (2D front plane)' : 'Average smallest knee angle'

  return (
    <div className="summary">
      <div className="summary__grid">
        <div>
          <h3 className="summary__heading">Session</h3>
          <Row label="Total repetitions" value={String(s.reps)} />
          <Row label="View used" value={front ? 'Front view' : `Side view (${s.nearSide ?? 'near'} side measured)`} />
          <Row label="Duration" value={formatDuration(s.durationMs)} />
          <Row label="Body tracked" value={formatPercent(s.trackedShare)} />
          {s.shallowAttempts > 0 && <Row label="Too shallow to count" value={String(s.shallowAttempts)} />}
          {s.cancelledReps > 0 && <Row label="Not counted (tracking or speed)" value={String(s.cancelledReps)} />}
        </div>

        <div>
          <h3 className="summary__heading">Measured averages</h3>
          {s.reps === 0 ? (
            <p className="metric__note">No complete squats were counted, so there are no averages.</p>
          ) : (
            <>
              <Row label={`${kneeLabel}, left`} value={front || s.nearSide === 'left' ? formatAngle(s.avgKneeAngle.left) : 'Not measured (far side)'} />
              <Row label={`${kneeLabel}, right`} value={front || s.nearSide === 'right' ? formatAngle(s.avgKneeAngle.right) : 'Not measured (far side)'} />
              <Row label="Average hip descent at the bottom" value={formatPercent(s.avgPeakDepth)} />
              {!front && <Row label="Average smallest hip angle" value={formatAngle(s.avgHipAngle)} />}
              {!front && <Row label="Average largest trunk lean" value={formatAngle(s.avgMaxTrunkLean)} />}
              {s.depthBreakdown &&
                (Object.keys(DEPTH_LABEL) as (keyof typeof DEPTH_LABEL)[]).map((k) => (
                  <Row key={k} label={`Depth: ${DEPTH_LABEL[k]}`} value={`${s.depthBreakdown![k]} of ${s.reps}`} />
                ))}
            </>
          )}
        </div>
      </div>

      <FormModelCard result={s.model} />

      <div>
        <h3 className="summary__heading">Observed movement deviations</h3>
        {s.reps === 0 ? (
          <p className="metric__note">None recorded: no reps were counted.</p>
        ) : s.deviations.length === 0 ? (
          <p className="metric__note">Nothing stood out in the measurements this view supports.</p>
        ) : (
          <ul className="obs-list">
            {s.deviations.map((d) => (
              <li key={d.id}>
                <span>{d.text}</span>
                <span className="obs-list__detail">
                  in {d.reps} of {s.reps} reps
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {s.suggestions.length > 0 && (
        <div>
          <h3 className="summary__heading">General exercises to practise</h3>
          <p className="metric__note">General ideas from a fixed library, not a treatment plan. Stop if anything hurts.</p>
          <ul className="exercise-list">
            {s.suggestions.map((e) => (
              <li key={e.id} className="exercise">
                <p className="exercise__name">{e.name}</p>
                <p className="exercise__how">{e.how}</p>
                <p className="exercise__why">{e.why}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="summary__heading">Measurement limitations</h3>
        <ul className="bullet-list">
          {s.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}
