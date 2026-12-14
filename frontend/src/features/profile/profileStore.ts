import { useSyncExternalStore } from 'react'

/**
 * The user's profile, emergency contact, consents and workout settings.
 *
 * Stored ONLY in this browser's localStorage on this device. It is never sent to the backend
 * except: the contact's number when the user asks to verify it, and the number + verification
 * token + the user's name when an emergency alert is sent. The backend keeps no copy.
 * localStorage is not encrypted by the app; it is protected by the device and browser profile.
 */
const KEY = 'moveguard.profile.v1'

export type TargetDepth = 'any' | 'near-parallel' | 'parallel-or-below'

export interface ContactVerification {
  status: 'unverified' | 'verified'
  /** Server-signed proof of verification. Only valid for this exact number. */
  token?: string
  verifiedAt?: string
}

export interface EmergencyContact {
  name: string
  relationship: string
  countryCode: string
  /** As typed (national number). */
  number: string
  /** Normalized E.164 number. */
  phone: string
  verification: ContactVerification
  savedAt: string
}

export interface Consents {
  /** User agrees that the contact may be notified in an emergency. */
  contactInEmergency: boolean
  /** User agrees to share their location in an emergency alert (asked from the browser only at that moment). */
  shareLocation: boolean
  /** User opts in to notifying the contact automatically if they do not answer a safety check-in. */
  autoNotifyOnNoResponse: boolean
  /** Send structured workout numbers (never video) to the AI service with questions. */
  shareWorkoutDataWithAI: boolean
  updatedAt: string | null
}

export interface WorkoutSettings {
  targetReps: number
  targetDepth: TargetDepth
  restSeconds: number
  checkInSeconds: number
  /** Experimental, unvalidated possible-fall check-in prompt. */
  distressDetection: boolean
  voiceCoaching: boolean
  readAnswersAloud: boolean
}

export interface Profile {
  version: 1
  userName: string
  contact: EmergencyContact | null
  consents: Consents
  settings: WorkoutSettings
  onboardingDone: boolean
}

export const DEFAULT_PROFILE: Profile = {
  version: 1,
  userName: '',
  contact: null,
  consents: { contactInEmergency: false, shareLocation: false, autoNotifyOnNoResponse: false, shareWorkoutDataWithAI: true, updatedAt: null },
  settings: { targetReps: 10, targetDepth: 'any', restSeconds: 60, checkInSeconds: 15, distressDetection: true, voiceCoaching: false, readAnswersAloud: false },
  onboardingDone: false,
}

export const LIMITS = {
  targetReps: [1, 100],
  restSeconds: [10, 600],
  checkInSeconds: [5, 120],
} as const

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)))

/** Applies the consent rules so stored state is always consistent. */
export function sanitize(p: Profile): Profile {
  const consents = { ...p.consents }
  if (!p.contact || !consents.contactInEmergency) consents.autoNotifyOnNoResponse = false
  if (!p.contact) consents.contactInEmergency = false
  const s = p.settings
  return {
    ...p,
    userName: p.userName.slice(0, 40),
    consents,
    settings: {
      ...s,
      targetReps: clamp(s.targetReps, LIMITS.targetReps),
      restSeconds: clamp(s.restSeconds, LIMITS.restSeconds),
      checkInSeconds: clamp(s.checkInSeconds, LIMITS.checkInSeconds),
    },
  }
}

function read(): Profile {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULT_PROFILE
    const p = JSON.parse(raw) as Partial<Profile>
    if (p?.version !== 1) return DEFAULT_PROFILE
    return sanitize({
      ...DEFAULT_PROFILE,
      ...p,
      consents: { ...DEFAULT_PROFILE.consents, ...p.consents },
      settings: { ...DEFAULT_PROFILE.settings, ...p.settings },
    } as Profile)
  } catch {
    return DEFAULT_PROFILE
  }
}

let current: Profile | null = null
const listeners = new Set<() => void>()

export function getProfile(): Profile {
  current ??= read()
  return current
}

export function updateProfile(change: (p: Profile) => Profile): Profile {
  const next = sanitize(change(getProfile()))
  current = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // storage blocked: keep it in memory for this page
  }
  listeners.forEach((l) => l())
  return next
}

export function updateSettings(patch: Partial<WorkoutSettings>) {
  return updateProfile((p) => ({ ...p, settings: { ...p.settings, ...patch } }))
}

export function updateConsents(patch: Partial<Omit<Consents, 'updatedAt'>>) {
  return updateProfile((p) => ({ ...p, consents: { ...p.consents, ...patch, updatedAt: new Date().toISOString() } }))
}

/** Saves the contact. A changed number always resets verification. */
export function saveContact(c: Omit<EmergencyContact, 'verification' | 'savedAt'>) {
  return updateProfile((p) => {
    const keep = p.contact && p.contact.phone === c.phone ? p.contact.verification : { status: 'unverified' as const }
    return { ...p, contact: { ...c, verification: keep, savedAt: new Date().toISOString() } }
  })
}

export function markContactVerified(phone: string, token: string) {
  return updateProfile((p) =>
    p.contact && p.contact.phone === phone ? { ...p, contact: { ...p.contact, verification: { status: 'verified', token, verifiedAt: new Date().toISOString() } } } : p,
  )
}

/** Removes the contact and every consent tied to it. */
export function removeContact() {
  return updateProfile((p) => ({
    ...p,
    contact: null,
    consents: { ...p.consents, contactInEmergency: false, shareLocation: false, autoNotifyOnNoResponse: false, updatedAt: new Date().toISOString() },
  }))
}

/** For tests only. */
export function resetProfileForTests() {
  current = null
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}

function subscribe(l: () => void) {
  listeners.add(l)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      current = read()
      l()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', onStorage)
  }
}

export function useProfile(): Profile {
  return useSyncExternalStore(subscribe, getProfile, getProfile)
}
