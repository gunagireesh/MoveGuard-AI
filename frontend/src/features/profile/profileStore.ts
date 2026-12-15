import { localStore, writeJson, readJson, scopedKey } from '../../lib/localStore'

/**
 * The user's profile, emergency contact, consents and workout settings.
 *
 * Stored in this browser's localStorage. When the user is signed in to an account it is also copied to
 * their own private row in the account database. It is never sent to the MoveGuard server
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
  /** Ask to message the emergency contact when the user reports discomfort (each time is still confirmed). */
  contactOnDiscomfort: boolean
  /** Experimental on-device voice measurements in check-ins. */
  voiceTrends: boolean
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
  /** Speak instructions and short corrections, not only the rep count. */
  voiceCorrections: boolean
  voiceRate: number
  voiceCommands: boolean
  /** Opt-in raised-arm gesture that opens the assistance question. */
  gestureHelp: boolean
  largeText: boolean
  highContrast: boolean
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
  consents: { contactInEmergency: false, shareLocation: false, autoNotifyOnNoResponse: false, shareWorkoutDataWithAI: false, contactOnDiscomfort: false, voiceTrends: false, updatedAt: null },
  settings: { targetReps: 10, targetDepth: 'any', restSeconds: 60, checkInSeconds: 15, distressDetection: true, voiceCoaching: false, readAnswersAloud: false, voiceCorrections: true, voiceRate: 1, voiceCommands: false, gestureHelp: false, largeText: false, highContrast: false },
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
  if (!p.contact || !consents.contactInEmergency) {
    consents.autoNotifyOnNoResponse = false
    consents.contactOnDiscomfort = false
  }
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

function parse(raw: unknown): Profile {
  const p = raw as Partial<Profile> | undefined
  if (p?.version !== 1) return DEFAULT_PROFILE
  const consents = { ...DEFAULT_PROFILE.consents, ...p.consents }
  // Older versions shared workout numbers with the AI service by default. Without a recorded choice that is off now.
  if (consents.updatedAt === null) consents.shareWorkoutDataWithAI = false
  return sanitize({ ...DEFAULT_PROFILE, ...p, consents, settings: { ...DEFAULT_PROFILE.settings, ...p.settings } } as Profile)
}

export const profileStore = localStore<Profile>(KEY, parse)
export const getProfile = profileStore.get
export const useProfile = profileStore.use

/** Marks that this profile has changes the account does not have yet. */
const DIRTY_KEY = 'moveguard.profileDirty.v1'
export const isProfileDirty = () => readJson(scopedKey(DIRTY_KEY)) === true
export const setProfileDirty = (v: boolean) => writeJson(scopedKey(DIRTY_KEY), v)
let edited = () => {}
export const onProfileEdit = (l: () => void) => (edited = l)

export function updateProfile(change: (p: Profile) => Profile): Profile {
  const next = sanitize(change(getProfile()))
  profileStore.set(next)
  setProfileDirty(true)
  edited()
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
    consents: { ...p.consents, contactInEmergency: false, shareLocation: false, autoNotifyOnNoResponse: false, contactOnDiscomfort: false, updatedAt: new Date().toISOString() },
  }))
}

/** For tests only. */
export const resetProfileForTests = () => profileStore.reset()
