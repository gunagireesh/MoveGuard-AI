import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useItemName } from '../../features/library/names'
import { workoutsCsv } from '../../features/reports/csv'
import { addPeriods, buckets, inRange, startOf, totals, type Period } from '../../features/workouts/stats'
import type { WorkoutRecord } from '../../features/workouts/types'
import { clock, formatDate, formatDateTime, locale, useT } from '../../i18n'
import { Chart } from '../charts/Charts'
import Choice from '../ui/Choice'
import { Tile } from '../workout/WorkoutSummary'
import ReportButtons from './ReportButtons'

const TITLE = { day: 'p.perDay', week: 'p.perWeek', month: 'p.perMonth' } as const

/** Totals, charts and history for a list of saved workouts. Used for the user's own progress and for shared records. */
export default function ProgressView({ list, link, who }: { list: WorkoutRecord[]; link: (w: WorkoutRecord) => string; who?: { name: string; age: number | null } }) {
  const t = useT()
  const nameOf = useItemName()
  const [period, setPeriod] = useState<Period>('day')
  const [exercise, setExercise] = useState('')
  const ids = useMemo(() => [...new Set(list.map((w) => w.exercise))], [list])
  const shown = exercise ? list.filter((w) => w.exercise === exercise) : list
  const [now] = useState(() => new Date())
  const bars = buckets(shown, period, now)
  const from = bars[0].start
  const inPeriod = shown.filter((w) => inRange(w, from, addPeriods('day', startOf('day', now), 1)))
  const sum = totals(inPeriod)
  const scored = shown.filter((w) => w.consistency.score !== null).slice(0, 20).reverse()
  const label = (d: Date) => d.toLocaleDateString(locale(), period === 'day' ? { weekday: 'short' } : period === 'week' ? { day: 'numeric', month: 'short' } : { month: 'short' })
  const full = (d: Date) => (period === 'month' ? d.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }) : formatDate(d))

  if (!list.length) return <p className="card card--light">{t('p.empty')}</p>
  return (
    <>
      <div className="row no-print">
        <Choice label={t('p.title')} value={period} onChange={setPeriod} options={(['day', 'week', 'month'] as const).map((p) => ({ value: p, label: t(`p.${p}`) }))} />
        <select className="input input--auto" aria-label={t('p.exercise')} value={exercise} onChange={(e) => setExercise(e.target.value)}>
          <option value="">{t('p.all')}</option>
          {ids.map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}
        </select>
      </div>
      <section className="card card--light stack">
        <div className="tiles">
          <Tile label={t('home.workouts')} value={sum.workouts} />
          <Tile label={t('home.minutes')} value={sum.minutes} />
          <Tile label={t('home.reps')} value={sum.reps} />
        </div>
        <Chart key={period} kind="bars" title={t(TITLE[period])} unit={` ${t('c.min')}`} points={bars.map((b) => ({ label: label(b.start), full: full(b.start), value: b.minutes }))} />
      </section>
      {scored.length > 1 && (
        <section className="card card--light stack">
          <Chart kind="line" title={t('p.consistency')} max={100} points={scored.map((w) => ({ label: new Date(w.startedAt).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }), full: `${nameOf(w.exercise)}, ${formatDateTime(w.startedAt)}`, value: w.consistency.score! }))} />
          <p className="note">{t('p.last20', { n: scored.length })} {t('con.explain')}</p>
        </section>
      )}
      <section className="card card--light stack">
        <h2 className="h2">{t('p.history')}</h2>
        <ul className="rows">
          {shown.slice(0, 100).map((w) => (
            <li key={w.id}>
              <Link to={link(w)} className="rows__main">
                <strong>{nameOf(w.exercise)}</strong>
                <span>{formatDateTime(w.startedAt)} · {w.reps ? `${w.reps} ${t('c.reps')}` : clock(w.holdMs ?? w.durationMs)}{w.tracking === 'manual' && ` · ${t('p.manual')}`}</span>
              </Link>
              <ChevronRight size={20} aria-hidden="true" className="no-print" />
            </li>
          ))}
        </ul>
      </section>
      <ReportButtons list={inPeriod} csv={() => workoutsCsv(inPeriod)} period={`${formatDateEn(from)} to ${formatDateEn(now)}`} who={who} />
    </>
  )
}
const formatDateEn = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
