import type { SupabaseClient } from '@supabase/supabase-js'
import { currentUid, localStore } from '../../lib/localStore'

/**
 * A list saved on the device first and then copied to the account.
 * Nothing waits for the network, and nothing unsent is ever dropped to make room.
 */
export type SyncState = 'device' | 'pending' | 'synced' | 'rejected'
export interface Stored<T> {
  data: T
  sync: SyncState
  error?: string
}
interface Box<T> {
  items: Stored<T>[]
  /** Ids deleted here that still have to be deleted in the account. */
  deleted: string[]
}

export class SyncError extends Error {
  readonly transient: boolean
  constructor(message: string, transient: boolean) {
    super(message)
    this.transient = transient
  }
}

/** Throws on a Supabase error. Network, server and sign-in problems are retried later; refused data is not. */
export function check<R extends { error: { message: string; code?: string } | null; status?: number }>(r: R): R {
  if (!r.error) return r
  const s = r.status ?? 0
  throw new SyncError(r.error.message, s === 0 || s === 401 || s === 408 || s === 429 || s >= 500)
}

export interface Remote<T> {
  upload: (c: SupabaseClient, uid: string, item: T) => Promise<void>
  remove: (c: SupabaseClient, id: string) => Promise<void>
  /** Newest items. `complete` is false when there may be older ones that were not fetched. */
  download: (c: SupabaseClient, uid: string) => Promise<{ items: T[]; complete: boolean }>
}

export class Collection<T extends { id: string }> {
  readonly store
  private readonly remote: Remote<T>
  private readonly max: number
  private readonly time: (t: T) => string
  onChange: () => void = () => {}

  constructor(base: string, remote: Remote<T>, time: (t: T) => string, max = 300) {
    this.remote = remote
    this.time = time
    this.max = max
    this.store = localStore<Box<T>>(base, (raw) => {
      const b = raw as Partial<Box<T>> | undefined
      return { items: Array.isArray(b?.items) ? b.items.filter((i) => i?.data?.id) : [], deleted: Array.isArray(b?.deleted) ? b.deleted : [] }
    })
  }

  all(): T[] {
    return this.store.get().items.map((i) => i.data)
  }
  /** React hook: the items, newest first. */
  useItems(): Stored<T>[] {
    return this.store.use().items
  }
  unsent(): number {
    return this.store.get().items.filter((i) => i.sync === 'pending').length + this.store.get().deleted.length
  }

  /** Writes the box. When storage is full, only items that are safe in the account are dropped from this device. */
  private write(box: Box<T>): boolean {
    box.items.sort((a, b) => this.time(b.data).localeCompare(this.time(a.data)))
    const items = [...box.items]
    const dropOldestSynced = () => {
      const i = items.findLastIndex((x) => x.sync === 'synced')
      if (i < 0) return false
      items.splice(i, 1)
      return true
    }
    while (items.length > this.max && dropOldestSynced());
    while (!this.store.set({ items: [...items], deleted: box.deleted })) if (!dropOldestSynced()) return false
    return true
  }

  /** Adds or replaces an item. Returns false when it could not be saved on this device. */
  put(item: T): boolean {
    const box = this.store.get()
    const sync: SyncState = currentUid() ? 'pending' : 'device'
    const ok = this.write({ items: [{ data: item, sync }, ...box.items.filter((i) => i.data.id !== item.id)], deleted: box.deleted.filter((d) => d !== item.id) })
    this.onChange()
    return ok
  }

  remove(id: string) {
    const box = this.store.get()
    const it = box.items.find((i) => i.data.id === id)
    if (!it) return
    const deleted = currentUid() && it.sync !== 'device' ? [...new Set([...box.deleted, id])] : box.deleted
    this.write({ items: box.items.filter((i) => i.data.id !== id), deleted })
    this.onChange()
  }

  private patch(uid: string, change: (b: Box<T>) => Box<T>) {
    // The user may have signed out or switched while a request was running.
    if (currentUid() === uid) this.write(change(this.store.get()))
  }

  async sync(c: SupabaseClient, uid: string): Promise<void> {
    for (const id of [...this.store.get().deleted]) {
      await this.remote.remove(c, id)
      this.patch(uid, (b) => ({ ...b, deleted: b.deleted.filter((d) => d !== id) }))
    }
    // Oldest first, so the account gets them in order.
    for (const it of this.store.get().items.filter((i) => i.sync === 'pending').reverse()) {
      if (currentUid() !== uid) return
      let next: Partial<Stored<T>> = { sync: 'synced', error: undefined }
      try {
        await this.remote.upload(c, uid, it.data)
      } catch (e) {
        if (!(e instanceof SyncError) || e.transient) throw e
        next = { sync: 'rejected', error: e.message }
      }
      // Only if it was not edited meanwhile.
      this.patch(uid, (b) => ({ ...b, items: b.items.map((x) => (x.data === it.data ? { ...x, ...next } : x)) }))
    }
    const got = await this.remote.download(c, uid)
    this.patch(uid, (b) => {
      const gone = new Set(b.deleted)
      const remote = new Map(got.items.filter((i) => !gone.has(i.id)).map((i) => [i.id, i]))
      const oldest = got.items.reduce((m, i) => (this.time(i) < m ? this.time(i) : m), '9')
      const keep = b.items.filter((i) => {
        if (i.sync !== 'synced') return true
        if (remote.has(i.data.id)) return false
        // Missing from the account: deleted on another device, unless it is simply older than what was fetched.
        return !got.complete && this.time(i.data) < oldest
      })
      const kept = new Set(keep.map((i) => i.data.id))
      return { deleted: b.deleted, items: [...keep, ...[...remote.values()].filter((i) => !kept.has(i.id)).map((data) => ({ data, sync: 'synced' as const }))] }
    })
  }
}
