import { localStore } from '../../lib/localStore'

/** Who the user is. Kept on the device and, when signed in, in the account's profile. */
export const LANGUAGES = ['en', 'ta', 'hi', 'te'] as const
export type Language = (typeof LANGUAGES)[number]
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', ta: 'தமிழ்', hi: 'हिन्दी', te: 'తెలుగు' }
export type Units = 'metric' | 'imperial'
export const EXPERIENCE = ['beginner', 'intermediate', 'advanced'] as const
export const GOALS = ['general_fitness', 'strength', 'mobility', 'weight_management', 'endurance', 'guided_recovery'] as const
export const EXERCISE_TYPES = ['squat', 'push-up', 'lunge', 'plank', 'yoga', 'running', 'deadlift'] as const
export type Role = 'patient' | 'caregiver' | 'physiotherapist' | 'admin'

export interface Person {
  fullName: string
  age: number | null
  heightCm: number | null
  weightKg: number | null
  language: Language
  units: Units
  experience: (typeof EXPERIENCE)[number] | null
  goal: (typeof GOALS)[number] | null
  exerciseTypes: string[]
  /** Set by the server only. Changing it here changes nothing except which menu is shown. */
  role: Role
  onboardedAt: string | null
  /** True until the latest edit has reached the account. */
  dirty: boolean
}

const browserLanguage = (): Language => {
  const l = typeof navigator === 'undefined' ? 'en' : (navigator.language ?? 'en').slice(0, 2)
  return (LANGUAGES as readonly string[]).includes(l) ? (l as Language) : 'en'
}

export const emptyPerson = (): Person => ({
  fullName: '', age: null, heightCm: null, weightKg: null, language: browserLanguage(), units: 'metric', experience: null, goal: null, exerciseTypes: [], role: 'patient', onboardedAt: null, dirty: false,
})

export const PERSON_LIMITS = { age: [13, 120], heightCm: [80, 250], weightKg: [20, 400] } as const

export const personStore = localStore<Person>('moveguard.person.v1', (raw) => ({ ...emptyPerson(), ...(raw as Partial<Person> | undefined) }))
export const getPerson = personStore.get
export const usePerson = personStore.use

let changed = () => {}
export const onPersonEdit = (l: () => void) => (changed = l)

export function updatePerson(patch: Partial<Omit<Person, 'role' | 'dirty'>>) {
  personStore.set({ ...personStore.get(), ...patch, dirty: true })
  changed()
}

const round1 = (n: number) => Math.round(n * 10) / 10
export const cmToFtIn = (cm: number) => {
  const total = Math.round(cm / 2.54)
  return { ft: Math.floor(total / 12), inch: total % 12 }
}
export const ftInToCm = (ft: number, inch: number) => round1((ft * 12 + inch) * 2.54)
export const kgToLb = (kg: number) => Math.round(kg * 2.2046226)
export const lbToKg = (lb: number) => round1(lb / 2.2046226)
export const formatHeight = (cm: number, u: Units) => (u === 'metric' ? `${Math.round(cm)} cm` : `${cmToFtIn(cm).ft} ft ${cmToFtIn(cm).inch} in`)
export const formatWeight = (kg: number, u: Units) => (u === 'metric' ? `${round1(kg)} kg` : `${kgToLb(kg)} lb`)
export const formatDistance = (m: number, u: Units) => (u === 'metric' ? `${(m / 1000).toFixed(2)} km` : `${(m / 1609.344).toFixed(2)} mi`)
