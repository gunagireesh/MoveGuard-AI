import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { usePerson, type Role } from '../../features/account/personStore'
import { syncNow, useSyncStatus } from '../../features/account/sync'
import { useAuth } from '../../features/auth/authContext'
import { useT } from '../../i18n'
import Button from '../ui/Button'

/** Private pages. With accounts set up they need a sign-in; without accounts the app works on this device only. */
export function RequireUser({ onboarded = true }: { onboarded?: boolean }) {
  const t = useT()
  const { status, recovering } = useAuth()
  const { pathname } = useLocation()
  const sync = useSyncStatus()
  const { onboardedAt } = usePerson()
  if (status === 'loading') return <p className="splash" role="status">{t('c.loading')}</p>
  if (status === 'signed-out') return <Navigate to="/auth/login" replace state={{ from: pathname }} />
  if (recovering) return <Navigate to="/auth/reset" replace />
  // A new device must read the account once before the app can say what is or is not there.
  if (status === 'signed-in' && !sync.loaded && !onboardedAt) {
    return (
      <div className="splash" role="status">
        <p>{sync.problem && !sync.running ? t('c.notLoaded') : t('c.loading')}</p>
        {sync.problem && !sync.running && <Button onClick={() => void syncNow()}>{t('c.retry')}</Button>}
      </div>
    )
  }
  if (onboarded && !onboardedAt) return <Navigate to="/onboarding" replace state={{ from: pathname }} />
  return <Outlet />
}

/** Hides pages of other roles. The database decides what can really be read. */
export function ForRoles({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { role } = usePerson()
  return roles.includes(role) ? children : <Navigate to="/" replace />
}
