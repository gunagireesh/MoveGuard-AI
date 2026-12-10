import { ShieldAlert } from 'lucide-react'
import { APP } from '../../config/app'

export default function Disclaimer({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`disclaimer ${compact ? 'disclaimer--compact' : ''}`.trim()} role="note">
      <ShieldAlert size={18} aria-hidden="true" />
      <p>{APP.disclaimer}</p>
    </div>
  )
}
