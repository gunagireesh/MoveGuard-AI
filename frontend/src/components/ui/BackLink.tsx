import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useT } from '../../i18n'

export default function BackLink({ to }: { to: string }) {
  const t = useT()
  return <Link to={to} className="back no-print"><ArrowLeft size={20} aria-hidden="true" /> {t('c.back')}</Link>
}
