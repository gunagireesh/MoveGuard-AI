import { accessToken } from './supabase'

/**
 * Calls to the MoveGuard backend (FastAPI, proxied at /api by Vite).
 * The browser never holds API keys or SMS credentials: those stay on the server.
 */
/** JSON headers plus the sign-in token, when there is one. The server checks the token itself. */
export async function authHeaders(): Promise<Record<string, string>> {
  const token = await accessToken().catch(() => null)
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
}

export interface ApiResult<T> {
  ok: boolean
  status: number
  data: T | null
}

export async function apiPost<T>(path: string, body: unknown, timeoutMs = 20000): Promise<ApiResult<T>> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
    let data: T | null = null
    try {
      data = (await res.json()) as T
    } catch {
      data = null
    }
    return { ok: res.ok, status: res.status, data }
  } catch {
    return { ok: false, status: 0, data: null } // network error, timeout or backend not running
  } finally {
    clearTimeout(timer)
  }
}

export interface BackendStatus {
  reachable: boolean
  ai: { available: boolean; provider: string | null; model: string | null }
  sms: { available: boolean; provider: string | null; test_mode: boolean }
  /** Missing when the server is an older version. */
  voice?: { available: boolean; provider: string | null }
  accounts?: { required: boolean; can_delete: boolean }
}

export const OFFLINE_STATUS: BackendStatus = {
  reachable: false,
  ai: { available: false, provider: null, model: null },
  sms: { available: false, provider: null, test_mode: false },
}

let cached: { at: number; value: BackendStatus } | null = null

/** Asks the backend what is configured. Cached for 30 s. Unreachable backend = nothing available. */
export async function getBackendStatus(force = false): Promise<BackendStatus> {
  if (!force && cached && Date.now() - cached.at < 30000) return cached.value
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 4000)
  let value = OFFLINE_STATUS
  try {
    const res = await fetch('/api/health', { signal: ctrl.signal })
    if (res.ok) {
      const d = (await res.json()) as Omit<BackendStatus, 'reachable'>
      if (d?.ai && d?.sms) value = { reachable: true, ai: d.ai, sms: d.sms, voice: d.voice, accounts: d.accounts }
    }
  } catch {
    value = OFFLINE_STATUS
  } finally {
    clearTimeout(timer)
  }
  cached = { at: Date.now(), value }
  return value
}
