import { check, Collection } from '../account/collection'

/** Numbers measured on this device from the sound level and pitch. Experimental. The recording itself is never kept. */
export interface Acoustic {
  /** Average loudness while speaking, in dB relative to full scale. Depends on the microphone and distance. */
  loudnessDb: number
  /** Share of the time with no speech (0–1). */
  pauseShare: number
  /** Middle voice pitch in Hz, or null when it was not clear. */
  pitchHz: number | null
  seconds: number
}
export interface CheckIn {
  id: string
  at: string
  /** Self-reported by the user, 0–10. */
  fatigue: number
  exertion: number
  discomfortNote: string
  comment: string
  method: 'voice' | 'manual'
  acoustic: Acoustic | null
}
interface Row { id: string; fatigue: number; exertion: number; discomfort_note: string; comment: string; input_method: CheckIn['method']; acoustic: Acoustic | null; checked_in_at: string }
const LIMIT = 200

export const checkins = new Collection<CheckIn>(
  'moveguard.checkins.v1',
  {
    upload: async (c, uid, k) => {
      const row: Row & { user_id: string } = { id: k.id, user_id: uid, fatigue: k.fatigue, exertion: k.exertion, discomfort_note: k.discomfortNote, comment: k.comment, input_method: k.method, acoustic: k.acoustic, checked_in_at: k.at }
      check(await c.from('voice_checkins').upsert(row, { onConflict: 'id', ignoreDuplicates: true }))
      // An entry that is already stored can only have its voice numbers removed.
      if (!k.acoustic) check(await c.from('voice_checkins').update({ acoustic: null }).eq('id', k.id))
    },
    remove: async (c, id) => {
      check(await c.from('voice_checkins').delete().eq('id', id))
    },
    download: async (c, uid) => {
      const r = check(await c.from('voice_checkins').select('id,fatigue,exertion,discomfort_note,comment,input_method,acoustic,checked_in_at').eq('user_id', uid).order('checked_in_at', { ascending: false }).limit(LIMIT))
      const items = ((r.data ?? []) as Row[]).map((x) => ({ id: x.id, at: x.checked_in_at, fatigue: x.fatigue, exertion: x.exertion, discomfortNote: x.discomfort_note, comment: x.comment, method: x.input_method, acoustic: x.acoustic }))
      return { items, complete: items.length < LIMIT }
    },
  },
  (k) => k.at,
)

/** Withdrawing the voice-trend consent also deletes the voice numbers already saved. */
export function removeAcoustic() {
  for (const k of checkins.all()) if (k.acoustic) checkins.put({ ...k, acoustic: null })
}
