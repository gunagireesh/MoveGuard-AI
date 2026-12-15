import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { apiPost } from '../../lib/api'
import { setScope } from '../../lib/localStore'
import { getSupabase } from '../../lib/supabase'
import { startSync, syncNow } from '../account/sync'
import { convertLegacyHistory } from '../workouts/store'
import { AuthCtx, toProblem, type AuthApi, type AuthResult, type AuthStatus } from './authContext'

const ok: AuthResult = { ok: true }

export default function AuthProvider({ children }: { children: ReactNode }) {
  const sb = getSupabase()
  const [status, setStatus] = useState<AuthStatus>(sb ? 'loading' : 'disabled')
  const [user, setUser] = useState<AuthApi['user']>(null)
  const [recovering, setRecovering] = useState(false)
  const [expired, setExpired] = useState(false)
  const leaving = useRef(false)

  useEffect(() => {
    startSync()
    if (!sb) {
      void convertLegacyHistory()
      return
    }
    const apply = (s: Session | null) => {
      // Storage is switched before React draws anything, so one account never shows another's data.
      setScope(s?.user.id ?? null)
      setUser(s ? { id: s.user.id, email: s.user.email ?? '' } : null)
      setStatus(s ? 'signed-in' : 'signed-out')
    }
    // Supabase asks not to call its own methods inside this callback, so work is started afterwards.
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'SIGNED_OUT') {
        setRecovering(false)
        if (!leaving.current) setExpired(true)
        leaving.current = false
      }
      if (event === 'SIGNED_IN') setExpired(false)
      apply(session)
      if (session && event !== 'TOKEN_REFRESHED') setTimeout(() => void syncNow(), 0)
    })
    return () => data.subscription.unsubscribe()
  }, [sb])

  const run = useCallback(async (f: () => Promise<{ error: { message: string } | null }>): Promise<AuthResult> => {
    try {
      const { error } = await f()
      return error ? { ok: false, problem: toProblem(error) } : ok
    } catch {
      return { ok: false, problem: 'network' }
    }
  }, [])

  const api = useMemo<AuthApi>(() => {
    if (!sb) return { status: 'disabled', user: null, recovering: false, expired: false, register: async () => ok, login: async () => ok, logout: async () => {}, sendReset: async () => ok, resendConfirmation: async () => ok, setPassword: async () => ok, deleteAccount: async () => 'not_available' }
    const home = window.location.origin
    return {
      status, user, recovering, expired,
      register: async ({ email, password, fullName, age, language }) => {
        let needsConfirmation = false
        const r = await run(async () => {
          const res = await sb.auth.signUp({ email, password, options: { data: { full_name: fullName, age, language }, emailRedirectTo: `${home}/` } })
          // With e-mail confirmation on, an address that already has an account returns a user without identities.
          if (!res.error && !res.data.session) {
            if (res.data.user?.identities?.length === 0) return { error: { message: '', code: 'user_already_exists' } }
            needsConfirmation = true
          }
          return res
        })
        return r.ok ? { ok: true, needsConfirmation } : r
      },
      login: (email, password) => run(() => sb.auth.signInWithPassword({ email, password })),
      logout: async () => {
        leaving.current = true
        await syncNow().catch(() => false)
        // "local" also works offline. Data that was not sent stays on this device under this account.
        await sb.auth.signOut({ scope: 'local' })
      },
      sendReset: (email) => run(() => sb.auth.resetPasswordForEmail(email, { redirectTo: `${home}/auth/reset` })),
      resendConfirmation: (email) => run(() => sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${home}/` } })),
      setPassword: async (password) => {
        const r = await run(() => sb.auth.updateUser({ password }))
        if (r.ok) setRecovering(false)
        return r
      },
      deleteAccount: async () => {
        const r = await apiPost<{ deleted?: boolean }>('/api/account/delete', { confirm: 'DELETE' })
        if (r.ok && r.data?.deleted && user) {
          for (const k of Object.keys(localStorage)) if (k.endsWith(`:${user.id}`)) localStorage.removeItem(k)
          leaving.current = true
          await sb.auth.signOut({ scope: 'local' })
          return 'deleted'
        }
        return r.status === 503 || r.status === 404 || r.status === 0 ? 'not_available' : 'failed'
      },
    }
  }, [sb, status, user, recovering, expired, run])

  return <AuthCtx.Provider value={api}>{children}</AuthCtx.Provider>
}
