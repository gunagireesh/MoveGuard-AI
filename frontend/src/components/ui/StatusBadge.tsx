export type Status = 'ready' | 'warning' | 'blocked' | 'planned' | 'checking' | 'idle'

const LABELS: Record<Status, string> = {
  ready: 'Ready',
  warning: 'Check',
  blocked: 'Unavailable',
  planned: 'Planned',
  checking: 'Checking',
  idle: 'Off',
}

export default function StatusBadge({ status, label }: { status: Status; label?: string }) {
  return (
    <span className={`badge badge--${status}`}>
      <span className="badge__dot" aria-hidden="true" />
      {label ?? LABELS[status]}
    </span>
  )
}
