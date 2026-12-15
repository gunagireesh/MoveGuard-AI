import type { SupabaseClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { currentUid, localStore } from '../../lib/localStore'
import { getSupabase } from '../../lib/supabase'
import { discomfort } from '../assist/discomfort'
import { checkins } from '../checkin/store'
import { favourites } from '../library/favourites'
import { plans } from '../plans/store'
import { getProfile, isProfileDirty, onProfileEdit, profileStore, sanitize, setProfileDirty, type Consents, type Profile } from '../profile/profileStore'
import { workouts } from '../workouts/store'
import { check, SyncError } from './collection'
import { onPersonEdit, personStore, type Person } from './personStore'

/**
 * Keeps this device and the account in step. Everything is saved on the device first, so the app
 * works offline; unsent changes are sent when the connection returns, when the app opens and after each change.
 */
export const COLLECTIONS = { workouts, discomfort, checkins, favourites, plans }
const LIST = Object.values(COLLECTIONS) as { unsent: () => number; sync: (c: SupabaseClient, uid: string) => Promise<void>; onChange: () => void; store: { subscribe: (l: () => void) => () => void; get: () => { items: { sync: string }[] } } }[]

// ---------------------------------------------------------------- profile row

const PERSON_COLUMNS = 'full_name,age,height_cm,weight_kg,language,units,experience,goal,exercise_types,role,onboarded_at'
interface ProfileRow { full_name: string; age: number | null; height_cm: number | string | null; weight_kg: number | string | null; language: Person['language']; units: Person['units']; experience: Person['experience']; goal: Person['goal']; exercise_types: string[]; role: Person['role']; onboarded_at: string | null }
const num = (v: number | string | null) => (v === null ? null : Number(v))

async function syncPerson(c: SupabaseClient, uid: string) {
  const local = personStore.get()
  if (local.dirty) {
    const { fullName, age, heightCm, weightKg, language, units, experience, goal, exerciseTypes, onboardedAt } = local
    check(await c.from('profiles').update({ full_name: fullName, age, height_cm: heightCm, weight_kg: weightKg, language, units, experience, goal, exercise_types: exerciseTypes, onboarded_at: onboardedAt }).eq('id', uid))
  }
  const r = check(await c.from('profiles').select(PERSON_COLUMNS).eq('id', uid).limit(1)).data as ProfileRow[] | null
  const row = r?.[0]
  if (!row) throw new SyncError('profile missing', false)
  const now = personStore.get()
  if (currentUid() !== uid) return
  // Edited again while this was running: keep the newer text, take only the role.
  if (now.dirty && now !== local) return void personStore.set({ ...now, role: row.role })
  personStore.set({
    fullName: row.full_name, age: row.age, heightCm: num(row.height_cm), weightKg: num(row.weight_kg), language: row.language, units: row.units,
    experience: row.experience, goal: row.goal, exerciseTypes: row.exercise_types, role: row.role, onboardedAt: row.onboarded_at, dirty: false,
  })
}

// ---------------------------------------------------------------- settings, contact and consents

const CONSENT_TYPE: Record<Exclude<keyof Consents, 'updatedAt'>, string> = {
  shareWorkoutDataWithAI: 'ai_workout_data', contactInEmergency: 'emergency_contact', shareLocation: 'emergency_location',
  autoNotifyOnNoResponse: 'auto_alert_no_response', contactOnDiscomfort: 'contact_on_discomfort', voiceTrends: 'voice_trends',
}

async function remoteConsents(c: SupabaseClient, uid: string) {
  const rows = (check(await c.from('user_consents').select('consent_type,granted,created_at').eq('user_id', uid).order('id', { ascending: false }).limit(300)).data ?? []) as { consent_type: string; granted: boolean; created_at: string }[]
  const latest = new Map<string, boolean>()
  for (const r of rows) if (!latest.has(r.consent_type)) latest.set(r.consent_type, r.granted)
  return { latest, at: rows[0]?.created_at ?? null }
}

async function syncProfile(c: SupabaseClient, uid: string) {
  const { latest, at } = await remoteConsents(c, uid)
  const keys = Object.keys(CONSENT_TYPE) as (keyof typeof CONSENT_TYPE)[]
  if (isProfileDirty()) {
    const p = getProfile()
    const { contact, consents, userName, settings, onboardingDone } = p
    check(await c.from('user_settings').upsert({ user_id: uid, settings: { ...settings, userName, onboardingDone }, emergency_contact: contact, updated_at: new Date().toISOString() }, { onConflict: 'user_id' }))
    const changed = keys.filter((k) => (latest.get(CONSENT_TYPE[k]) ?? false) !== consents[k])
    if (changed.length) check(await c.from('user_consents').insert(changed.map((k) => ({ user_id: uid, consent_type: CONSENT_TYPE[k], granted: consents[k] }))))
    if (currentUid() === uid && getProfile() === p) setProfileDirty(false)
    return
  }
  const row = ((check(await c.from('user_settings').select('settings,emergency_contact').eq('user_id', uid).limit(1)).data ?? []) as { settings: Partial<Profile['settings']> & { userName?: string; onboardingDone?: boolean }; emergency_contact: Profile['contact'] }[])[0]
  if (!row || currentUid() !== uid || isProfileDirty()) return
  const { userName, onboardingDone, ...settings } = row.settings
  const local = getProfile()
  const consents = { ...local.consents, updatedAt: at }
  for (const k of keys) consents[k] = latest.get(CONSENT_TYPE[k]) ?? false
  profileStore.set(sanitize({ ...local, userName: userName ?? '', onboardingDone: onboardingDone ?? false, settings: { ...local.settings, ...settings }, contact: row.emergency_contact, consents }))
}

// ---------------------------------------------------------------- running it

export interface SyncStatus {
  running: boolean
  /** Changes on this device that the account does not have yet. */
  unsent: number
  /** Entries the server refused. They stay on this device. */
  rejected: number
  problem: boolean
  /** False until this device has read the account once, so the app never shows "nothing here" too early. */
  loaded: boolean
}
let status: SyncStatus = { running: false, unsent: 0, rejected: 0, problem: false, loaded: false }
const listeners = new Set<() => void>()
const loadedStore = localStore<boolean>('moveguard.accountLoaded.v1', (r) => r === true)

function refresh(patch: Partial<SyncStatus> = {}) {
  const signedIn = currentUid() !== null
  const next: SyncStatus = {
    ...status, ...patch,
    unsent: signedIn ? LIST.reduce((n, l) => n + l.unsent(), 0) + (isProfileDirty() ? 1 : 0) + (personStore.get().dirty ? 1 : 0) : 0,
    rejected: signedIn ? LIST.reduce((n, l) => n + l.store.get().items.filter((i) => i.sync === 'rejected').length, 0) : 0,
    loaded: loadedStore.get(),
  }
  if ((Object.keys(next) as (keyof SyncStatus)[]).every((k) => next[k] === status[k])) return
  status = next
  listeners.forEach((l) => l())
}
export const useSyncStatus = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    () => status,
    () => status,
  )
export const getSyncStatus = () => status

let current: Promise<boolean> | null = null
let again = false

/** Sends and fetches everything. Returns true when the account and this device agree. */
export function syncNow(): Promise<boolean> {
  if (current) {
    again = true
    return current
  }
  const c = getSupabase()
  const uid = currentUid()
  if (!c || !uid) return Promise.resolve(false)
  refresh({ running: true })
  current = (async () => {
    let ok = true
    // Consents first: the database refuses voice numbers without one. Workouts before discomfort reports that point to them.
    for (const step of [syncPerson, syncProfile, ...LIST.map((l) => l.sync.bind(l))]) {
      if (currentUid() !== uid) return false
      try {
        await step(c, uid)
      } catch (e) {
        ok = false
        if (!(e instanceof SyncError)) console.warn('[sync]', e)
        else if (e.transient) break
        else console.warn('[sync] refused:', e.message)
      }
    }
    if (ok && currentUid() === uid) loadedStore.set(true)
    refresh({ problem: !ok })
    return ok
  })().finally(() => {
    current = null
    refresh({ running: false })
    if (again) {
      again = false
      schedule()
    }
  })
  return current
}

let timer: ReturnType<typeof setTimeout> | undefined
export function schedule(ms = 400) {
  refresh()
  if (!currentUid()) return
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), ms)
}

let started = false
export function startSync() {
  if (started) return
  started = true
  for (const l of LIST) l.onChange = () => schedule()
  onProfileEdit(() => schedule(800))
  onPersonEdit(() => schedule(800))
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => schedule(0))
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') schedule(0)
    })
    // A slow server or captive Wi-Fi fires no "online" event, so unsent work is retried every minute.
    setInterval(() => {
      if (status.unsent > 0 && navigator.onLine) schedule(0)
    }, 60000)
  }
}
