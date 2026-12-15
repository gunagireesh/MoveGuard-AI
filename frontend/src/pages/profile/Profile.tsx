import { Link } from 'react-router-dom'
import { BadgeCheck, BookOpen, ChevronRight, Dumbbell, HandHelping, HeartPulse, Info, ListChecks, Lock, LogOut, Settings, ShieldCheck, UserRound, Users, type LucideIcon } from 'lucide-react'
import Button from '../../components/ui/Button'
import { usePerson } from '../../features/account/personStore'
import { useAuth } from '../../features/auth/authContext'
import { useT } from '../../i18n'

export default function Profile() {
  const t = useT()
  const p = usePerson()
  const { status, user, logout } = useAuth()
  const account = status === 'signed-in'
  const rows: [string, LucideIcon, string, boolean][] = [
    ['/profile/details', UserRound, t('pr.personal'), true],
    ['/profile/settings', Settings, t('pr.settings'), true],
    ['/workout', Dumbbell, t('nav.workout'), p.role === 'caregiver' || p.role === 'physiotherapist'],
    ['/library', BookOpen, t('nav.library'), p.role !== 'admin'],
    ['/plans', ListChecks, t('nav.plans'), p.role === 'patient'],
    ['/checkin', HeartPulse, t('ck.title'), p.role === 'patient'],
    ['/assist', HandHelping, t('as.report'), p.role === 'patient'],
    ['/safety', ShieldCheck, t('sf.title'), p.role !== 'admin'],
    ['/care', Users, t('pr.care'), p.role === 'patient'],
    ['/verification', BadgeCheck, t('pr.physio'), account && p.role === 'caregiver'],
    ['/profile/privacy', Lock, t('pr.privacy'), true],
    ['/about', Info, t('pr.about'), true],
  ]
  return (
    <div className="page page--narrow">
      <div>
        <h1 className="h1">{p.fullName || t('pr.title')}</h1>
        {user && <p className="note">{user.email}</p>}
      </div>
      {status === 'disabled' && <p className="note note--box">{t('auth.off')}</p>}
      <nav className="link-rows" aria-label={t('pr.title')}>
        {rows.filter((r) => r[3]).map(([to, Icon, text]) => (
          <Link key={to} to={to} className="link-row">
            <Icon size={24} aria-hidden="true" />
            <span>{text}</span>
            <ChevronRight size={20} aria-hidden="true" />
          </Link>
        ))}
      </nav>
      {account && <Button variant="secondary" icon={<LogOut size={20} aria-hidden="true" />} onClick={() => void logout()}>{t('auth.logout')}</Button>}
    </div>
  )
}
