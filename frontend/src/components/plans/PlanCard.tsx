import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck } from 'lucide-react'
import { findItem } from '../../features/library/catalogue'
import { trackLink, useItemName } from '../../features/library/names'
import type { Plan } from '../../features/plans/store'
import { formatDate, useT } from '../../i18n'

/** "Clinician reviewed" comes only from the approval the database recorded for this exact plan. */
export default function PlanCard({ plan, children, links = true }: { plan: Plan; children?: ReactNode; links?: boolean }) {
  const t = useT()
  const nameOf = useItemName()
  return (
    <section className="card card--light stack">
      <h2 className="h2">{plan.title}</h2>
      {plan.approval ? (
        <p className="note note--good"><BadgeCheck size={18} aria-hidden="true" /> {t('plan.reviewed', { name: plan.approval.name, date: formatDate(plan.approval.at) })}</p>
      ) : (
        <p className="note">{t(plan.source === 'self' ? 'plan.mine' : plan.source === 'suggestion' ? 'plan.idea' : 'plan.clinician')}</p>
      )}
      <ul className="rows">
        {plan.items.map((i, n) => {
          const c = findItem(i.exerciseId)
          const dose = [i.sets && `${i.sets} ${t('c.sets')}`, i.reps && `${i.reps} ${t('c.reps')}`, i.holdSeconds && `${i.holdSeconds} ${t('c.sec')}`, i.daysPerWeek && `${t('plan.days')}: ${i.daysPerWeek}`].filter(Boolean).join(' · ')
          return (
            <li key={n}>
              <div className="rows__main"><strong>{nameOf(i.exerciseId)}</strong><span>{dose}</span>{i.notes && <span>{i.notes}</span>}</div>
              {links && c && <Link className="btn btn--secondary" to={trackLink(c)}>{t(c.tracker ? 'w.start' : 'lib.manual')}</Link>}
            </li>
          )
        })}
      </ul>
      {plan.notes && <p>{plan.notes}</p>}
      {plan.approval?.note && <p className="note">{plan.approval.note}</p>}
      {children}
    </section>
  )
}
