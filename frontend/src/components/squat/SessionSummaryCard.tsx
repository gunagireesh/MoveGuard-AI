import { useMemo } from 'react'
import type { SessionSummary } from '../../features/squat/analyzer'
import { buildFeedback, type ReliabilityLevel } from '../../features/feedback/feedbackEngine'
import { formatAngle, formatDuration, formatPercent } from '../../features/squat/format'
import { CategoryGrid, ExerciseSuggestions, FindingCard } from '../feedback/FeedbackSections'
import FormModelCard from './FormModelCard'

const DEPTH_LABEL = {
  'parallel-or-below': 'Hips at or below knee height',
  'near-parallel': 'Near parallel (knee angle 100° or less)',
  'above-parallel': 'Above parallel',
} as const

const RELIABILITY_LABEL: Record<ReliabilityLevel, string> = {
  good: 'Good',
  reduced: 'Reduced',
  insufficient: 'Too low for feedback',
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="summary-row">
      <span className="summary-row__label">{label}</span>
      <span className="summary-row__value">{value}</span>
    </div>
  )
}

function SectionHead({ kind, title, note }: { kind: 'measured' | 'rules' | 'ml'; title: string; note: string }) {
  const tag = { measured: 'Measured', rules: 'Rule-based feedback', ml: 'Experimental ML' }[kind]
  return (
    <div className="fb-section__head">
      <span className={`fb-kind fb-kind--${kind}`}>{tag}</span>
      <h3 className="summary__heading">{title}</h3>
      <p className="metric__note">{note}</p>
    </div>
  )
}

/**
 * End-of-session results (Phase 6A dashboard). Built only from the reps that were actually counted.
 * Three clearly separated layers: what the camera measured, rule-based feedback from those
 * measurements, and the experimental Phase 5 ML result.
 */
export default function SessionSummaryCard({ summary: s }: { summary: SessionSummary }) {
  const fb = useMemo(() => buildFeedback(s), [s])
  const front = s.view === 'front'
  const kneeLabel = front ? 'Knee angle at the bottom (2D front plane)' : 'Smallest knee angle'
  const exerciseNames = Object.fromEntries(fb.exercises.map((e) => [e.exercise.id, e.exercise.name]))
  const observed = fb.findings.filter((f) => f.status === 'observed')
  const occasional = fb.findings.filter((f) => f.status === 'occasional')

  return (
    <div className="summary">
      {/* 1. Overview */}
      <section className="fb-overview" aria-label="Session overview">
        <p className="fb-headline">{fb.headline}</p>
        <div className="fb-tiles">
          <div className="fb-tile">
            <span className="fb-tile__label">Repetitions</span>
            <span className="fb-tile__value">{s.reps}</span>
          </div>
          <div className="fb-tile">
            <span className="fb-tile__label">Camera view</span>
            <span className="fb-tile__value">{front ? 'Front' : 'Side'}</span>
            {!front && <span className="fb-tile__hint">{s.nearSide ?? 'near'} side measured</span>}
          </div>
          <div className="fb-tile">
            <span className="fb-tile__label">Tracking quality</span>
            <span className={`fb-tile__value fb-rel--${fb.reliability.level}`}>{RELIABILITY_LABEL[fb.reliability.level]}</span>
            <span className="fb-tile__hint">
              {formatPercent(s.trackedShare)} tracked · {fb.reliability.reliableReps} of {s.reps} reps reliable
            </span>
          </div>
          <div className="fb-tile">
            <span className="fb-tile__label">Duration</span>
            <span className="fb-tile__value">{formatDuration(s.durationMs)}</span>
          </div>
        </div>
        {fb.reliability.notes.length > 0 && (
          <ul className="bullet-list fb-rel-notes">
            {fb.reliability.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
      </section>

      {/* 2. Measured */}
      <section className="fb-section fb-section--measured">
        <SectionHead kind="measured" title="What the camera measured" note="Averages over the counted reps, from MediaPipe landmarks. No interpretation." />
        {s.reps === 0 ? (
          <p className="metric__note">No complete squats were counted, so there are no measurements.</p>
        ) : (
          <div className="summary__grid">
            <div>
              <Row label={`${kneeLabel}, left knee`} value={front || s.nearSide === 'left' ? formatAngle(s.avgKneeAngle.left) : 'Not measured (far side)'} />
              <Row label={`${kneeLabel}, right knee`} value={front || s.nearSide === 'right' ? formatAngle(s.avgKneeAngle.right) : 'Not measured (far side)'} />
              <Row label="Hip descent at the bottom" value={formatPercent(s.avgPeakDepth)} />
              {!front && <Row label="Smallest hip angle" value={formatAngle(s.avgHipAngle)} />}
              {!front && <Row label="Largest trunk lean" value={formatAngle(s.avgMaxTrunkLean)} />}
            </div>
            <div>
              {s.depthBreakdown &&
                (Object.keys(DEPTH_LABEL) as (keyof typeof DEPTH_LABEL)[]).map((k) => (
                  <Row key={k} label={`Depth: ${DEPTH_LABEL[k]}`} value={`${s.depthBreakdown![k]} of ${s.reps}`} />
                ))}
              {s.shallowAttempts > 0 && <Row label="Too shallow to count" value={String(s.shallowAttempts)} />}
              {s.cancelledReps > 0 && <Row label="Not counted (tracking or speed)" value={String(s.cancelledReps)} />}
              {!front && s.heelMeasuredReps !== null && <Row label="Reps with clear heel points" value={`${s.heelMeasuredReps} of ${s.reps}`} />}
            </div>
          </div>
        )}
      </section>

      {/* 3. Rule-based feedback */}
      <section className="fb-section fb-section--rules">
        <SectionHead
          kind="rules"
          title="Movement feedback"
          note="Fixed rules compare each measurement with a reference value. Only reps with reliable tracking are used. These describe movement only and are not a diagnosis."
        />
        <CategoryGrid categories={fb.categories} />

        {observed.length > 0 && (
          <div className="fb-findings">
            <h4 className="fb-subheading">Observed movement deviations</h4>
            {observed.map((f) => (
              <FindingCard key={f.observationId} finding={f} exerciseNames={exerciseNames} />
            ))}
          </div>
        )}
        {occasional.length > 0 && (
          <div className="fb-findings">
            <h4 className="fb-subheading">Seen occasionally (lower certainty)</h4>
            {occasional.map((f) => (
              <FindingCard key={f.observationId} finding={f} exerciseNames={exerciseNames} />
            ))}
          </div>
        )}
        {fb.canGiveFeedback && fb.findings.length === 0 && <p className="metric__note">Nothing went past the reference values in what this view can measure.</p>}

        {fb.trackingTips.length > 0 && (
          <div className="fb-tips">
            <h4 className="fb-subheading">To improve tracking next time</h4>
            <ul className="bullet-list">
              {fb.trackingTips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        )}

        <h4 className="fb-subheading">Suggested exercises</h4>
        {fb.exercises.length > 0 ? (
          <ExerciseSuggestions exercises={fb.exercises} />
        ) : (
          <p className="metric__note">
            {fb.canGiveFeedback
              ? 'None: exercises are only suggested for patterns that were seen consistently.'
              : 'None: there were not enough reliable measurements to base a suggestion on.'}
          </p>
        )}
      </section>

      {/* 4. Experimental ML */}
      <section className="fb-section fb-section--ml">
        <SectionHead
          kind="ml"
          title="Experimental model result"
          note="Shown for comparison only. It is not used for the feedback or exercises above, and it is not a reliable classifier."
        />
        <FormModelCard result={s.model} />
      </section>

      {/* 5. Limitations */}
      <section className="fb-section">
        <h3 className="summary__heading">Measurement limitations</h3>
        <ul className="bullet-list">
          {s.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}
