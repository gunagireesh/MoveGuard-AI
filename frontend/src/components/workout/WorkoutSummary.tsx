import type { ReactNode } from 'react'
import { clock, label, useT } from '../../i18n'
import type { WorkoutRecord } from '../../features/workouts/types'

export function Tile({ label: l, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="tile">
      <span className="tile__value">{value}</span>
      <span className="tile__label">{l}</span>
      {hint && <small>{hint}</small>}
    </div>
  )
}

/** The main numbers of one workout. Only what was measured or typed in. */
export function MainNumbers({ w }: { w: WorkoutRecord }) {
  const t = useT()
  return (
    <div className="tiles">
      {(w.reps > 0 || w.targetReps !== null) && <Tile label={t('c.reps')} value={w.targetReps ? `${w.reps} / ${w.targetReps}` : w.reps} hint={w.sideReps ? `${t('w.left')} ${w.sideReps.left} · ${t('w.right')} ${w.sideReps.right}` : undefined} />}
      {w.tracking === 'manual' && w.sets > 1 && <Tile label={t('c.sets')} value={w.sets} />}
      {w.holdMs !== null && <Tile label={t('w.hold')} value={clock(w.holdMs)} />}
      <Tile label={t('w.time')} value={clock(w.durationMs)} />
    </div>
  )
}

export function ConsistencyBox({ w }: { w: WorkoutRecord }) {
  const t = useT()
  const c = w.consistency
  return (
    <div className="consistency">
      <p className="consistency__head">
        <span>{t('con.title')}</span>
        <strong>{c.score === null ? t('con.none') : `${c.score} / 100`}</strong>
      </p>
      {c.reason && <p className="note">{t(`con.${c.reason}`)}</p>}
      {c.parts.length > 0 && (
        <ul className="meters">
          {c.parts.map((p) => (
            <li key={p.code}>
              <span>{t(`con.p.${p.code}`)}</span>
              <span className="meter" aria-hidden="true">
                <span style={{ width: `${p.score}%` }} />
              </span>
              <span>{p.score}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="note">{t('con.explain')}</p>
    </div>
  )
}

export function Observations({ w }: { w: WorkoutRecord }) {
  const t = useT()
  if (w.tracking === 'manual') return null
  return (
    <div>
      <h3 className="h3">{t('p.observations')}</h3>
      {w.observations.length === 0 ? (
        <p className="note">{t('p.noObs')}</p>
      ) : (
        <ul className="obs-list">
          {w.observations.map((o) => (
            <li key={o.code}>
              <span>
                <strong>{label(t, 'obs', o.code)}</strong>
                <small>{label(t, 'cue', o.code)}</small>
              </span>
              {o.total > 1 && <span>{t('p.ofReps', { n: o.seen, m: o.total })}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
