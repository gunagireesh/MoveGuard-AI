import { FORM_MODEL_INFO, type FormModelResult } from '../../features/squat/formModel'

const TITLE: Record<FormModelResult['status'], string> = {
  ok: '',
  uncertain: 'Uncertain',
  'not-reliable-view': 'No model result for this view',
  'insufficient-data': 'Not enough data for a model result',
  'unsupported-view': 'View not supported by the model',
}

/**
 * Phase 5 session-level form model result. Shows the model's classification only when
 * every input check passed; otherwise a clear non-result with the reason.
 * No confidence percentage is shown: the dataset is too small to verify calibration.
 */
export default function FormModelCard({ result: r }: { result: FormModelResult }) {
  const verdict = r.status === 'ok' && r.label !== null
  const tone = verdict ? (r.label === 'good' ? 'good' : 'bad') : 'neutral'
  return (
    <div className={`form-model form-model--${tone}`}>
      <div className="form-model__head">
        <h3 className="summary__heading">Form model (experimental baseline)</h3>
        <span className="form-model__version">v{r.modelVersion}</span>
      </div>
      <p className="form-model__result">
        {verdict ? (r.label === 'good' ? 'Resembles the “good form” sessions' : 'Resembles the “bad form” sessions') : TITLE[r.status]}
      </p>
      {r.reasons.map((reason) => (
        <p key={reason} className="metric__note">
          {reason}
        </p>
      ))}
      {verdict && r.contributions.length > 0 && (
        <>
          <p className="form-model__sub">Measurements that influenced this result most:</p>
          <ul className="bullet-list">
            {r.contributions.map((c) => (
              <li key={c.feature}>{c.text}</li>
            ))}
          </ul>
        </>
      )}
      <p className="metric__note">
        A small model trained on {FORM_MODEL_INFO.trainingSessions} labelled videos ({FORM_MODEL_INFO.trainingParticipants} people) from a public dataset. On {FORM_MODEL_INFO.testSessions}{' '}
        held-out sessions from new people it was right {Math.round(FORM_MODEL_INFO.testAccuracy * 100)}% of the time, so treat it as a rough
        pattern match. This is an experimental baseline, not MoveGuard's final classifier. It describes movement only and is not a
        diagnosis or an injury assessment.
      </p>
    </div>
  )
}
