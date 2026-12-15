import { lazy, Suspense } from 'react'
import { useItemName } from '../../features/library/names'
import { workoutCsv } from '../../features/reports/csv'
import { metricText } from '../../features/workouts/format'
import type { WorkoutRecord } from '../../features/workouts/types'
import { clock, formatDateTime, label, useT } from '../../i18n'
import { Chart } from '../charts/Charts'
import { ConsistencyBox, MainNumbers, Observations } from '../workout/WorkoutSummary'
import ReportButtons from './ReportButtons'

const SessionSummaryCard = lazy(() => import('../squat/SessionSummaryCard'))

/** Everything saved about one workout. */
export default function WorkoutReport({ w, who }: { w: WorkoutRecord; who?: { name: string; age: number | null } }) {
  const t = useT()
  const nameOf = useItemName()
  const cols = [...new Map(w.repRecords.flatMap((r) => r.values).map((m) => [m.code, m])).values()]
  return (
    <>
      <div>
        <h1 className="h1">{nameOf(w.exercise)}</h1>
        <p className="note">{formatDateTime(w.startedAt)}{w.tracking === 'manual' && ` · ${t('p.manual')}`}{w.view && ` · ${t('w.view')}: ${t(`w.${w.view}`)}`}</p>
      </div>
      <section className="card card--light stack">
        <MainNumbers w={w} />
        {w.distanceM && <p>{(w.distanceM / 1000).toFixed(2)} km</p>}
        {w.note && <p>{w.note}</p>}
        {w.tracking === 'camera' && <ConsistencyBox w={w} />}
        <Observations w={w} />
      </section>
      {w.tracking === 'camera' && (
        <section className="card card--light stack">
          {w.repRecords.length > 1 && <Chart kind="bars" title={`${t('p.reps')} (${t('p.seconds')})`} unit={` ${t('c.sec')}`} points={w.repRecords.slice(-40).map((r) => ({ label: String(r.index), full: t('p.repN', { n: r.index }), value: Math.round(r.durationMs / 100) / 10 }))} />}
          <details className="fold fold--plain">
            <summary>{t('w.more')}</summary>
            <dl className="numbers">
              <div><dt>{t('w.tracked')}</dt><dd>{w.trackedShare === null ? '' : `${Math.round(w.trackedShare * 100)} %`}</dd></div>
              <div><dt>{t('w.notCounted')}</dt><dd>{w.notCounted}</dd></div>
              {w.metrics.map((m) => <div key={m.code}><dt>{label(t, 'metric', m.code)}</dt><dd>{metricText(m)}</dd></div>)}
            </dl>
            {w.repRecords.length > 0 && (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>#</th><th>{t('w.time')}</th>{cols.map((m) => <th key={m.code}>{label(t, 'metric', m.code)}</th>)}<th>{t('p.observations')}</th></tr></thead>
                  <tbody>
                    {w.repRecords.map((r) => (
                      <tr key={r.index}>
                        <td>{r.index}{r.side && ` ${t(`w.${r.side}`)}`}</td>
                        <td>{clock(r.durationMs)}</td>
                        {cols.map((c) => { const v = r.values.find((m) => m.code === c.code); return <td key={c.code}>{v ? metricText(v) : ''}</td> })}
                        <td>{r.codes.map((c) => label(t, 'obs', c)).join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </details>
        </section>
      )}
      {w.squat && (
        <details className="card card--light fold">
          <summary>{t('p.squatReport')}</summary>
          <Suspense fallback={<p>{t('c.loading')}</p>}><div lang="en"><SessionSummaryCard summary={w.squat} /></div></Suspense>
        </details>
      )}
      <ReportButtons list={[w]} csv={() => workoutCsv(w)} period={new Date(w.startedAt).toLocaleDateString('en-GB')} who={who} file="workout" />
    </>
  )
}
