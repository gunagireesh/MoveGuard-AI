import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { GitCompareArrows, Trash2 } from 'lucide-react'
import ProgressView from '../../components/progress/ProgressView'
import WorkoutReport from '../../components/progress/WorkoutReport'
import BackLink from '../../components/ui/BackLink'
import Button from '../../components/ui/Button'
import { useItemName } from '../../features/library/names'
import { compare } from '../../features/workouts/stats'
import { deleteWorkout, workouts } from '../../features/workouts/store'
import { formatDateTime, label, useT } from '../../i18n'

export function Progress() {
  const t = useT()
  const list = workouts.useItems().map((i) => i.data)
  return (
    <div className="page page--narrow">
      <h1 className="h1">{t('p.title')}</h1>
      <ProgressView list={list} link={(w) => `/progress/${w.id}`} />
      {list.length > 1 && <Link to="/compare" className="link-row no-print"><GitCompareArrows size={24} aria-hidden="true" /><span>{t('p.compare')}<small>{t('p.compareHint')}</small></span></Link>}
    </div>
  )
}

export function WorkoutDetail() {
  const t = useT()
  const { id } = useParams()
  const navigate = useNavigate()
  const w = workouts.useItems().find((i) => i.data.id === id)?.data
  return (
    <div className="page page--narrow">
      <BackLink to="/progress" />
      {!w ? <p>{t('lib.noMatch')}</p> : (
        <>
          <WorkoutReport w={w} />
          <div className="row no-print">
            <Button variant="secondary" to={`/compare?b=${w.id}`} icon={<GitCompareArrows size={18} aria-hidden="true" />}>{t('p.compare')}</Button>
            <Button
              variant="danger" icon={<Trash2 size={18} aria-hidden="true" />}
              onClick={() => {
                if (!window.confirm(t('p.deleteAsk'))) return
                deleteWorkout(w)
                void navigate('/progress')
              }}
            >
              {t('c.delete')}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

export function Compare() {
  const t = useT()
  const nameOf = useItemName()
  const [params] = useSearchParams()
  const all = workouts.useItems().map((i) => i.data)
  const [bId, setB] = useState(params.get('b') ?? '')
  const [aId, setA] = useState('')
  const ok = all.filter((w) => all.some((x) => x.id !== w.id && x.exercise === w.exercise))
  const b = ok.find((w) => w.id === bId) ?? ok[0]
  const others = b ? ok.filter((w) => w.exercise === b.exercise && w.id !== b.id) : []
  const a = others.find((w) => w.id === aId) ?? others.find((w) => w.startedAt < b.startedAt) ?? others[0]
  const [first, second] = a && b && a.startedAt > b.startedAt ? [b, a] : [a, b]
  const text = (code: string) => (code === 'reps' ? t('c.reps') : code === 'hold' ? t('w.hold') : code === 'minutes' ? t('w.minutes') : code === 'consistency' ? t('con.title') : label(t, 'metric', code))
  const u = (x: string) => (x === 'deg' ? '°' : x && x !== 'min' && x !== 'spm' ? ` ${x}` : '')
  const pick = (value: string, set: (id: string) => void, list: typeof ok, name: string) => (
    <label className="field field--grow">
      <span className="field__label">{name}</span>
      <select className="input" value={value} onChange={(e) => set(e.target.value)}>
        {list.map((w) => <option key={w.id} value={w.id}>{nameOf(w.exercise)}, {formatDateTime(w.startedAt)}</option>)}
      </select>
    </label>
  )
  return (
    <div className="page page--narrow">
      <BackLink to="/progress" />
      <h1 className="h1">{t('p.compare')}</h1>
      {!first || !second ? <p className="card card--light">{t('p.noCompare')}</p> : (
        <section className="card card--light stack">
          <div className="row">{pick(b.id, (id) => { setB(id); setA('') }, ok, '1')}{pick(a.id, setA, others, '2')}</div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th /><th>{t('p.before')}<br /><small>{formatDateTime(first.startedAt)}</small></th><th>{t('p.after')}<br /><small>{formatDateTime(second.startedAt)}</small></th><th>{t('p.change')}</th></tr></thead>
              <tbody>
                {compare(first, second).map((r) => {
                  const d = Math.round((r.after - r.before) * 10) / 10
                  return <tr key={r.code}><th scope="row">{text(r.code)}</th><td>{r.before}{u(r.unit)}</td><td>{r.after}{u(r.unit)}</td><td>{d > 0 ? '+' : ''}{d}{u(r.unit)}</td></tr>
                })}
              </tbody>
            </table>
          </div>
          <p className="note">{t('c.disclaimer')}</p>
        </section>
      )}
    </div>
  )
}
