import type { CategoryResult, CategoryState, Finding, SuggestedExercise } from '../../features/feedback/feedbackEngine'
import { EXERCISE_GUIDANCE_NOTICE } from '../../features/squat/exerciseLibrary'

const STATE_LABEL: Record<CategoryState, string> = {
  deviation: 'Stood out',
  occasional: 'Occasional',
  'within-reference': 'Within reference',
  'not-in-this-view': 'Not measured in this view',
  'not-measurable': 'Not measurable',
  'insufficient-data': 'Not enough data',
  'tracking-ok': 'Good',
  'tracking-issues': 'Incomplete',
}

const STATE_TONE: Record<CategoryState, 'attention' | 'caution' | 'ok' | 'muted'> = {
  deviation: 'attention',
  occasional: 'caution',
  'within-reference': 'ok',
  'not-in-this-view': 'muted',
  'not-measurable': 'muted',
  'insufficient-data': 'muted',
  'tracking-ok': 'ok',
  'tracking-issues': 'caution',
}

/** One tile per observation category: what was measured, and whether it went past the reference value. */
export function CategoryGrid({ categories }: { categories: CategoryResult[] }) {
  return (
    <div className="fb-cats">
      {categories.map((c) => (
        <div key={c.category} className={`fb-cat fb-cat--${STATE_TONE[c.state]}`} data-category={c.category} data-state={c.state}>
          <div className="fb-cat__head">
            <span className="fb-cat__title">{c.title}</span>
            <span className={`fb-chip fb-chip--${STATE_TONE[c.state]}`}>{STATE_LABEL[c.state]}</span>
          </div>
          <p className="fb-cat__summary">{c.summary}</p>
          {c.measurements.length > 0 && (
            <dl className="fb-measures">
              {c.measurements.map((m) => (
                <div key={m.label}>
                  <dt>{m.label}</dt>
                  <dd>{m.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      ))}
    </div>
  )
}

/** A rule-based finding: the measurement behind it, a plain explanation, and its uncertainty. */
export function FindingCard({ finding: f, exerciseNames }: { finding: Finding; exerciseNames: Record<string, string> }) {
  const occasional = f.status === 'occasional'
  return (
    <article className={`fb-finding${occasional ? ' fb-finding--occasional' : ''}`} data-observation={f.observationId}>
      <header className="fb-finding__head">
        <h4 className="fb-finding__title">{f.title}</h4>
        <span className={`fb-chip fb-chip--${occasional ? 'caution' : 'attention'}`}>
          {occasional ? 'Occasional' : 'Consistent'}: {f.repsSeen} of {f.repsChecked} reps
        </span>
      </header>
      <p className="fb-finding__text">{f.explanation}</p>
      <dl className="fb-measures fb-measures--finding">
        <div>
          <dt>Measurement that triggered it</dt>
          <dd>{f.measurement.label}</dd>
        </div>
        <div>
          <dt>Measured value</dt>
          <dd className="fb-strong">
            {f.measurement.value}
            {f.measurement.range && <span className="fb-muted"> (range {f.measurement.range})</span>}
          </dd>
        </div>
        <div>
          <dt>Reference value</dt>
          <dd>{f.measurement.reference}</dd>
        </div>
      </dl>
      {f.uncertainty.length > 0 && (
        <div className="fb-uncertainty">
          <p className="fb-uncertainty__title">How sure is this?</p>
          <ul>
            {f.uncertainty.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
        </div>
      )}
      {f.exerciseIds.length > 0 && (
        <p className="fb-muted">Related exercises: {f.exerciseIds.map((id) => exerciseNames[id] ?? id).join(', ')}</p>
      )}
      {occasional && <p className="fb-muted">No exercises are suggested for patterns seen only occasionally.</p>}
    </article>
  )
}

/** Exercise suggestions from the curated library, each with the reason it was suggested. */
export function ExerciseSuggestions({ exercises }: { exercises: SuggestedExercise[] }) {
  return (
    <div>
      <p className="fb-notice">{EXERCISE_GUIDANCE_NOTICE}</p>
      <ul className="fb-exercises">
        {exercises.map(({ exercise: e, reasons }) => (
          <li key={e.id} className="fb-exercise" data-exercise={e.id}>
            <div className="fb-exercise__head">
              <p className="exercise__name">{e.name}</p>
              <span className="fb-muted">{e.targetMovement}</span>
            </div>
            <div className="fb-exercise__why">
              <span className="fb-label">Why it is suggested</span>
              <ul>
                {reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <p>{e.purpose}</p>
            </div>
            <div>
              <span className="fb-label">How to do it</span>
              <ol className="fb-steps">
                {e.instructions.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
            <div>
              <span className="fb-label">Safety</span>
              <ul className="fb-safety">
                {e.safety.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
            <p className="fb-source">
              Source: {e.review.basis} Review: {e.review.status === 'reviewed' && e.review.reviewer ? `reviewed by ${e.review.reviewer}` : 'not yet reviewed by a qualified professional'}.
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
