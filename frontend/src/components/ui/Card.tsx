import type { ReactNode } from 'react'

interface CardProps {
  title?: string
  subtitle?: string
  action?: ReactNode
  variant?: 'light' | 'dark'
  className?: string
  children: ReactNode
}

export default function Card({ title, subtitle, action, variant = 'light', className = '', children }: CardProps) {
  return (
    <section className={`card card--${variant} ${className}`.trim()}>
      {(title || action) && (
        <header className="card__header">
          <div>
            {title && <h2 className="card__title">{title}</h2>}
            {subtitle && <p className="card__subtitle">{subtitle}</p>}
          </div>
          {action && <div className="card__action">{action}</div>}
        </header>
      )}
      <div className="card__body">{children}</div>
    </section>
  )
}
