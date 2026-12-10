import type { LucideIcon } from 'lucide-react'

interface StatCardProps {
  label: string
  /** Leave undefined when there is no real data yet; an em dash is shown. */
  value?: string | number
  hint: string
  icon: LucideIcon
  accent?: 'orange' | 'blue'
}

export default function StatCard({ label, value, hint, icon: Icon, accent = 'orange' }: StatCardProps) {
  return (
    <div className="stat-card">
      <div className={`stat-card__icon stat-card__icon--${accent}`}>
        <Icon size={18} aria-hidden="true" />
      </div>
      <p className="stat-card__label">{label}</p>
      <p className="stat-card__value">{value ?? '—'}</p>
      <p className="stat-card__hint">{hint}</p>
    </div>
  )
}
