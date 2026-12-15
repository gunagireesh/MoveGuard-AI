import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import PlanCard from '../components/plans/PlanCard'
import PlanEditor from '../components/plans/PlanEditor'
import Button from '../components/ui/Button'
import { usePerson } from '../features/account/personStore'
import { IDEAS_BY_GOAL } from '../features/library/catalogue'
import { planItem } from '../features/plans/item'
import { newPlan, plans, type Plan } from '../features/plans/store'
import { useT } from '../i18n'

export default function Plans() {
  const t = useT()
  const { goal } = usePerson()
  const list = plans.useItems().map((i) => i.data)
  const [editing, setEditing] = useState<Plan | null>(null)
  const [failed, setFailed] = useState(false)
  const ideas = goal && IDEAS_BY_GOAL[goal] ? newPlan({ id: 'idea', title: t(`goal.${goal}`), source: 'suggestion', items: IDEAS_BY_GOAL[goal].map(planItem) }) : null
  if (editing) {
    return (
      <div className="page page--narrow">
        <h1 className="h1">{t('plan.title')}</h1>
        {failed && <p className="note note--bad" role="alert">{t('c.failed')}</p>}
        <PlanEditor plan={editing} onCancel={() => setEditing(null)} onSave={(p) => { if (plans.put(p)) setEditing(null); else setFailed(true) }} />
      </div>
    )
  }
  return (
    <div className="page page--narrow">
      <h1 className="h1">{t('plan.title')}</h1>
      {list.length === 0 && <p className="note">{t('plan.empty')}</p>}
      {list.filter((p) => p.status !== 'draft').map((p) => (
        <PlanCard key={p.id} plan={p}>
          {p.source !== 'clinician' && (
            <div className="row">
              <Button variant="secondary" icon={<Pencil size={18} aria-hidden="true" />} onClick={() => setEditing(p)}>{t('c.edit')}</Button>
              <Button variant="secondary" icon={<Trash2 size={18} aria-hidden="true" />} onClick={() => window.confirm(t('plan.deleteAsk')) && plans.remove(p.id)}>{t('c.delete')}</Button>
            </div>
          )}
        </PlanCard>
      ))}
      <Button icon={<Plus size={20} aria-hidden="true" />} onClick={() => setEditing(newPlan({}))}>{t('plan.new')}</Button>
      {ideas && !list.some((p) => p.source === 'suggestion' && p.title === ideas.title) && (
        <>
          <h2 className="h2">{t('plan.ideas')}</h2>
          <PlanCard plan={ideas}><Button variant="secondary" onClick={() => plans.put(newPlan({ title: ideas.title, source: ideas.source, items: ideas.items }))}>{t('plan.use')}</Button></PlanCard>
        </>
      )}
    </div>
  )
}
