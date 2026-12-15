import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { CATALOGUE } from '../../features/library/catalogue'
import { useItemName } from '../../features/library/names'
import { isHold, planItem } from '../../features/plans/item'
import type { Plan, PlanItem } from '../../features/plans/store'
import { useT } from '../../i18n'
import Button from '../ui/Button'

/** Used by patients for their own plans and by physiotherapists for connected patients. */
export default function PlanEditor({ plan, onSave, onCancel }: { plan: Plan; onSave: (p: Plan) => void | Promise<void>; onCancel: () => void }) {
  const t = useT()
  const nameOf = useItemName()
  const [title, setTitle] = useState(plan.title)
  const [notes, setNotes] = useState(plan.notes)
  const [items, setItems] = useState(plan.items)
  const [busy, setBusy] = useState(false)
  const set = (n: number, patch: Partial<PlanItem>) => setItems((l) => l.map((x, i) => (i === n ? { ...x, ...patch } : x)))
  const number = (label: string, value: number | null, max: number, on: (v: number | null) => void) => (
    <label className="field">
      <span className="field__label">{label}</span>
      <input className="input" type="number" inputMode="numeric" min={1} max={max} value={value ?? ''} onChange={(e) => on(e.target.value === '' ? null : Math.min(max, Math.max(1, Math.round(Number(e.target.value)) || 1)))} />
    </label>
  )
  const ready = title.trim().length > 0 && items.length > 0
  return (
    <form
      className="card card--light stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (!ready || busy) return
        setBusy(true)
        void Promise.resolve(onSave({ ...plan, title: title.trim(), notes: notes.trim(), items })).finally(() => setBusy(false))
      }}
    >
      <label className="field"><span className="field__label">{t('plan.name')}</span><input className="input" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      {items.map((it, n) => (
        <fieldset key={n} className="plan-item">
          <legend>{nameOf(it.exerciseId)}</legend>
          <div className="form-grid form-grid--tight">
            {number(t('c.sets'), it.sets, 20, (sets) => set(n, { sets }))}
            {isHold(it.exerciseId) ? number(t('plan.holdSec'), it.holdSeconds, 600, (holdSeconds) => set(n, { holdSeconds })) : number(t('c.reps'), it.reps, 200, (reps) => set(n, { reps }))}
            {number(t('plan.days'), it.daysPerWeek, 7, (daysPerWeek) => set(n, { daysPerWeek }))}
          </div>
          <button type="button" className="icon-btn" aria-label={`${t('c.remove')}: ${nameOf(it.exerciseId)}`} onClick={() => setItems((l) => l.filter((_, i) => i !== n))}><Trash2 size={20} /></button>
        </fieldset>
      ))}
      {items.length < 20 && (
        <label className="field">
          <span className="field__label"><Plus size={16} aria-hidden="true" /> {t('plan.addExercise')}</span>
          <select className="input" value="" onChange={(e) => e.target.value && setItems((l) => [...l, planItem(e.target.value)])}>
            <option value="">{t('c.choose')}</option>
            {CATALOGUE.map((c) => <option key={c.id} value={c.id}>{nameOf(c.id)}</option>)}
          </select>
        </label>
      )}
      <label className="field"><span className="field__label">{t('c.notes')} ({t('c.optional')})</span><textarea className="input" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <div className="row"><Button type="submit" disabled={!ready || busy}>{t('c.save')}</Button><Button variant="secondary" onClick={onCancel}>{t('c.cancel')}</Button></div>
    </form>
  )
}
