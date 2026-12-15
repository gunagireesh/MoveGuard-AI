import { useSyncExternalStore } from 'react'

/**
 * Browser storage, kept apart per account. Signed out (or without accounts) the plain key is used;
 * signed in, the account id is added, so two people on one device never see each other's data.
 */
let uid: string | null = null
const scopeListeners = new Set<() => void>()

export const currentUid = () => uid
export const scopedKey = (base: string, id: string | null = uid) => (id ? `${base}:${id}` : base)
export function setScope(next: string | null) {
  if (next === uid) return
  uid = next
  scopeListeners.forEach((l) => l())
}

export function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined
  }
}

/** False when storage is full or blocked. */
export function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export interface LocalStore<T> {
  get: () => T
  /** Returns false when the value could only be kept in memory. */
  set: (value: T) => boolean
  subscribe: (l: () => void) => () => void
  use: () => T
  readScope: (id: string | null) => T
  reset: () => void
}

export function localStore<T>(base: string, parse: (raw: unknown) => T): LocalStore<T> {
  let cache: { key: string; value: T } | null = null
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((l) => l())
  scopeListeners.add(notify)

  const get = () => {
    const key = scopedKey(base)
    if (cache?.key !== key) cache = { key, value: parse(readJson(key)) }
    return cache.value
  }
  const set = (value: T) => {
    const key = scopedKey(base)
    cache = { key, value }
    const ok = writeJson(key, value)
    notify()
    return ok
  }
  const subscribe = (l: () => void) => {
    listeners.add(l)
    const onStorage = (e: StorageEvent) => {
      if (e.key !== scopedKey(base)) return
      cache = null
      l()
    }
    if (typeof window !== 'undefined') window.addEventListener?.('storage', onStorage)
    return () => {
      listeners.delete(l)
      if (typeof window !== 'undefined') window.removeEventListener?.('storage', onStorage)
    }
  }
  return {
    get,
    set,
    subscribe,
    use: () => useSyncExternalStore(subscribe, get, get),
    readScope: (id) => parse(readJson(scopedKey(base, id))),
    reset: () => {
      cache = null
      try {
        localStorage.removeItem(scopedKey(base))
      } catch {
        // storage blocked
      }
      notify()
    },
  }
}
