import { currentUid, localStore, readJson, scopedKey } from '../../lib/localStore'
import { stableId } from '../../lib/ids'
import { discomfort } from '../assist/discomfort'
import { checkins } from '../checkin/store'
import { readHistory } from '../history/history'
import { favourites } from '../library/favourites'
import { plans } from '../plans/store'
import { DEFAULT_PROFILE, getProfile, profileStore, updateProfile } from '../profile/profileStore'
import { fromLegacy, workouts } from '../workouts/store'
import { personStore, updatePerson } from './personStore'

/**
 * Data made on this device before signing in. After sign-in the user is asked whether it is theirs.
 * Nothing is copied without a yes, and the originals are never deleted here.
 * Ids are derived from the account and the old id, so importing twice changes nothing.
 */
export interface DeviceData { workouts: number; discomfort: number; checkins: number; plans: number; favourites: number; contact: boolean }

const decision = localStore<'ask' | 'imported' | 'declined'>('moveguard.importDecision.v1', (r) => (r === 'imported' || r === 'declined' ? r : 'ask'))
export const useImportDecision = decision.use
export const declineImport = () => decision.set('declined')
export const askImportAgain = () => decision.set('ask')

const dataOf = <T>(c: { store: { readScope: (id: string | null) => { items: { data: T }[] } } }) => c.store.readScope(null).items.map((i) => i.data)

async function deviceWorkouts() {
  const list = dataOf(workouts)
  const known = new Set(list.map((w) => w.legacyId).filter(Boolean))
  const old = await Promise.all(readHistory().filter((e) => !known.has(e.id)).map(async (e) => fromLegacy(e, await stableId('device', e.id))))
  return [...list, ...old]
}

export async function findDeviceData(): Promise<DeviceData> {
  return {
    workouts: (await deviceWorkouts()).length, discomfort: dataOf(discomfort).length, checkins: dataOf(checkins).length, plans: dataOf(plans).length, favourites: dataOf(favourites).length,
    contact: profileStore.readScope(null).contact !== null,
  }
}
export const hasDeviceData = (d: DeviceData) => d.contact || d.workouts + d.discomfort + d.checkins + d.plans + d.favourites > 0

export async function importDeviceData(): Promise<{ ok: boolean; workouts: number }> {
  const uid = currentUid()
  if (!uid) return { ok: false, workouts: 0 }
  const id = (old: string) => stableId(uid, old)
  let ok = true
  let n = 0
  const put = <T extends { id: string }>(c: { all: () => T[]; put: (t: T) => boolean }, item: T) => {
    if (currentUid() !== uid) ok = false
    else if (!c.all().some((x) => x.id === item.id)) ok = c.put(item) && ok
  }
  const sessionIds = new Map<string, string>()
  for (const w of await deviceWorkouts()) {
    const next = await id(w.id)
    sessionIds.set(w.id, next)
    put(workouts, { ...w, id: next })
    n += 1
  }
  for (const d of dataOf(discomfort)) put(discomfort, { ...d, id: await id(d.id), sessionId: d.sessionId ? (sessionIds.get(d.sessionId) ?? null) : null })
  for (const k of dataOf(checkins)) put(checkins, { ...k, id: await id(k.id), acoustic: getProfile().consents.voiceTrends ? k.acoustic : null })
  for (const p of dataOf(plans)) put(plans, { ...p, id: await id(p.id), patientId: null, approval: null, source: p.source === 'clinician' ? 'self' : p.source })
  for (const f of dataOf(favourites)) put(favourites, f)

  const old = profileStore.readScope(null)
  if (currentUid() === uid && readJson(scopedKey('moveguard.profile.v1', null)) !== undefined) {
    // Settings and the contact fill gaps only. Consents are asked again: they belong to a person, not to a device.
    updateProfile((p) => ({ ...p, userName: p.userName || old.userName, contact: p.contact ?? old.contact, settings: JSON.stringify(p.settings) === JSON.stringify(DEFAULT_PROFILE.settings) ? old.settings : p.settings }))
  }
  const person = personStore.readScope(null)
  const now = personStore.get()
  if (currentUid() === uid && !now.onboardedAt) {
    updatePerson({ heightCm: now.heightCm ?? person.heightCm, weightKg: now.weightKg ?? person.weightKg, goal: now.goal ?? person.goal, experience: now.experience ?? person.experience, exerciseTypes: now.exerciseTypes.length ? now.exerciseTypes : person.exerciseTypes })
  }
  if (ok && currentUid() === uid) decision.set('imported')
  return { ok, workouts: n }
}
