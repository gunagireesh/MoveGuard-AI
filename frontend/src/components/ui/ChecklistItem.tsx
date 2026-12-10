import StatusBadge, { type Status } from './StatusBadge'

interface ChecklistItemProps {
  title: string
  detail: string
  status: Status
  statusLabel?: string
}

export default function ChecklistItem({ title, detail, status, statusLabel }: ChecklistItemProps) {
  return (
    <li className="check-item">
      <div>
        <p className="check-item__title">{title}</p>
        <p className="check-item__detail">{detail}</p>
      </div>
      <StatusBadge status={status} label={statusLabel} />
    </li>
  )
}
