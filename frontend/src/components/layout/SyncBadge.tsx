import { useEffect, useState } from 'react'
import { CloudAlert, CloudCheck, CloudOff, RefreshCw, Smartphone } from 'lucide-react'
import { syncNow, useSyncStatus } from '../../features/account/sync'
import { useAuth } from '../../features/auth/authContext'
import { useT } from '../../i18n'

/** Shows honestly whether everything has reached the account. A tap sends again. */
export default function SyncBadge({ text = false }: { text?: boolean }) {
  const t = useT()
  const { status } = useAuth()
  const s = useSyncStatus()
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const f = () => setOnline(navigator.onLine)
    window.addEventListener('online', f)
    window.addEventListener('offline', f)
    return () => {
      window.removeEventListener('online', f)
      window.removeEventListener('offline', f)
    }
  }, [])
  if (status === 'signed-out' || status === 'loading') return null
  const [Icon, message] =
    status === 'disabled' ? [Smartphone, t('sync.device')]
    : !online ? [CloudOff, s.unsent ? `${t('c.offline')}. ${t('sync.waiting', { n: s.unsent })}` : t('c.offline')]
    : s.running ? [RefreshCw, t('sync.running')]
    : s.rejected ? [CloudAlert, t('sync.rejected', { n: s.rejected })]
    : s.unsent || s.problem ? [CloudAlert, s.unsent ? t('sync.waiting', { n: s.unsent }) : t('c.notLoaded')]
    : [CloudCheck, t('sync.ok')]
  const body = (
    <>
      <Icon size={18} aria-hidden="true" />
      {text && <span>{message}</span>}
    </>
  )
  if (status === 'disabled') return <span className="sync" title={message}>{body}{!text && <span className="sr-only">{message}</span>}</span>
  return (
    <button type="button" className="sync" title={message} aria-label={`${message}. ${t('sync.now')}`} disabled={s.running || !online} onClick={() => void syncNow()}>
      {body}
    </button>
  )
}
