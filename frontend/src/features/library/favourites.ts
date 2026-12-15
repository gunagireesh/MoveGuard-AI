import { check, Collection } from '../account/collection'

export const favourites = new Collection<{ id: string; at: string }>(
  'moveguard.favourites.v1',
  {
    upload: async (c, uid, f) => {
      check(await c.from('favourite_exercises').upsert({ user_id: uid, exercise_id: f.id, created_at: f.at }, { onConflict: 'user_id,exercise_id', ignoreDuplicates: true }))
    },
    remove: async (c, id) => {
      check(await c.from('favourite_exercises').delete().eq('exercise_id', id))
    },
    download: async (c, uid) => {
      const r = check(await c.from('favourite_exercises').select('exercise_id,created_at').eq('user_id', uid).limit(500))
      return { items: ((r.data ?? []) as { exercise_id: string; created_at: string }[]).map((x) => ({ id: x.exercise_id, at: x.created_at })), complete: true }
    },
  },
  (f) => f.at,
)
export function toggleFavourite(id: string) {
  if (favourites.all().some((f) => f.id === id)) favourites.remove(id)
  else favourites.put({ id, at: new Date().toISOString() })
}
