import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { usePerson } from '../../features/account/personStore'
import { CATALOGUE, findItem } from '../../features/library/catalogue'
import { useItemName } from '../../features/library/names'
import { manualWorkout, workouts } from '../../features/workouts/store'
import { useT } from '../../i18n'

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)

/** For workouts done without the camera. Saved and shown as "written down", never as measured. */
export default function ManualLog() {
  const t = useT()
  const nameOf = useItemName()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { units } = usePerson()
  const [exercise, setExercise] = useState(() => findItem(params.get('exercise') ?? '')?.id ?? 'squat')
  const [latest] = useState(() => local(new Date()))
  const [when, setWhen] = useState(latest)
  const [minutes, setMinutes] = useState('10')
  const [sets, setSets] = useState('')
  const [reps, setReps] = useState('')
  const [distance, setDistance] = useState('')
  const [note, setNote] = useState('')
  const [bad, setBad] = useState(false)
  const cardio = findItem(exercise)?.category === 'cardio'

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const num = (v: string) => Number(v.replace(',', '.') || 0)
    const start = new Date(when)
    const ok = num(minutes) > 0 && num(minutes) <= 600 && num(sets) >= 0 && num(sets) <= 50 && num(reps) >= 0 && num(reps) <= 1000 && num(distance) >= 0 && num(distance) <= 300 && start.getTime() <= Date.now() + 60000
    const metres = cardio && num(distance) > 0 ? Math.round(num(distance) * (units === 'metric' ? 1000 : 1609.344)) : null
    if (!ok || !workouts.put(manualWorkout({ exercise, startedAt: start, durationMs: num(minutes) * 60000, reps: Math.round(num(reps)), sets: Math.max(1, Math.round(num(sets))), distanceM: metres, note: note.trim() }))) return setBad(true)
    void navigate('/progress')
  }
  const number = (label: string, value: string, set: (v: string) => void) => (
    <label className="field">
      <span className="field__label">{label}</span>
      <input className="input" inputMode="decimal" value={value} onChange={(e) => set(e.target.value)} />
    </label>
  )
  return (
    <form className="page page--narrow" onSubmit={submit}>
      <h1 className="h1">{t('w.manual')}</h1>
      <section className="card card--light stack">
        <label className="field">
          <span className="field__label">{t('p.exercise')}</span>
          <select className="input" value={exercise} onChange={(e) => setExercise(e.target.value)}>
            {CATALOGUE.map((c) => <option key={c.id} value={c.id}>{nameOf(c.id)}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field__label">{t('c.date')}</span>
          <input className="input" type="datetime-local" value={when} max={latest} onChange={(e) => setWhen(e.target.value)} />
        </label>
        <div className="form-grid form-grid--tight">
          {number(t('w.minutes'), minutes, setMinutes)}
          {number(t('c.sets'), sets, setSets)}
          {number(t('c.reps'), reps, setReps)}
          {cardio && number(t('w.distance', { unit: units === 'metric' ? 'km' : 'mi' }), distance, setDistance)}
        </div>
        <label className="field">
          <span className="field__label">{t('c.notes')} ({t('c.optional')})</span>
          <textarea className="input" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {bad && <p className="note note--bad" role="alert">{t('c.failed')}</p>}
        <Button type="submit">{t('w.manualDone')}</Button>
      </section>
    </form>
  )
}
