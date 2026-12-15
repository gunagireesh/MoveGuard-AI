import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * The Supabase client, or null when accounts are not set up (the app then keeps data on this device).
 * Only the publishable key belongs here. What each user can read or change is decided by the
 * database rules in supabase/migrations, not by this code.
 */
export function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true
  const payload = key.split('.')[1]
  if (!payload) return false
  try {
    return (JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string }).role === 'service_role'
  } catch {
    return false
  }
}

export function makeClient(url: string, key: string): SupabaseClient | null {
  if (!url || !key) return null
  if (isSecretKey(key)) {
    console.error('[accounts] VITE_SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Accounts are switched off. Remove it and rotate that key in Supabase.')
    return null
  }
  try {
    return createClient(url, key, { db: { retry: false } }) // the app retries by itself (see account/sync.ts)
  } catch (e) {
    console.error('[accounts] VITE_SUPABASE_URL is not valid', e)
    return null
  }
}

const env = (import.meta.env ?? {}) as Record<string, string | undefined>
let client = makeClient((env.VITE_SUPABASE_URL ?? '').trim(), (env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim())

export const getSupabase = () => client
export const accountsEnabled = () => client !== null
/** For tests only. */
export function setSupabaseForTests(c: SupabaseClient | null) {
  client = c
}

export async function accessToken(): Promise<string | null> {
  if (!client) return null
  const { data } = await client.auth.getSession()
  return data.session?.access_token ?? null
}
