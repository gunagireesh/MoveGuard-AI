import { newId } from '../../lib/ids'
import { check, Collection } from '../account/collection'
import { SyncError } from '../account/collection'

export const DISCOMFORT_KINDS = ['knee', 'hip', 'back', 'shoulder', 'leg', 'fatigue', 'dizziness', 'breathing', 'general'] as const
export const SEVERITIES = ['mild', 'moderate', 'severe'] as const
export const STARTED = ['now', 'today', 'this_week', 'longer'] as const
export type DiscomfortKind = (typeof DISCOMFORT_KINDS)[number]

export interface DiscomfortReport {
  id: string
  sessionId: string | null
  kind: DiscomfortKind
  bodyArea: string
  severity: (typeof SEVERITIES)[number]
  started: (typeof STARTED)[number]
  notes: string
  via: 'button' | 'gesture' | 'voice'
  at: string
}

/** These always get the "stop and get help" advice, whatever severity was chosen. Not a diagnosis: simply cautious. */
export const isUrgent = (r: Pick<DiscomfortReport, 'kind' | 'severity'>) => r.severity === 'severe' || r.kind === 'dizziness' || r.kind === 'breathing'

interface Row { id: string; session_id: string | null; kind: DiscomfortKind; body_area: string | null; severity: DiscomfortReport['severity']; started: DiscomfortReport['started']; notes: string; reported_via: DiscomfortReport['via']; reported_at: string }
export const fromRow = (r: Row): DiscomfortReport => ({ id: r.id, sessionId: r.session_id, kind: r.kind, bodyArea: r.body_area ?? '', severity: r.severity, started: r.started, notes: r.notes, via: r.reported_via, at: r.reported_at })
const LIMIT = 200

export const discomfort = new Collection<DiscomfortReport>(
  'moveguard.discomfort.v1',
  {
    upload: async (c, uid, d) => {
      const row: Row & { user_id: string } = { id: d.id, user_id: uid, session_id: d.sessionId, kind: d.kind, body_area: d.bodyArea || null, severity: d.severity, started: d.started, notes: d.notes, reported_via: d.via, reported_at: d.at }
      try {
        check(await c.from('discomfort_reports').upsert(row, { onConflict: 'id', ignoreDuplicates: true }))
      } catch (e) {
        // The workout it belonged to was never saved or was deleted: the report itself still matters.
        if (!(e instanceof SyncError) || e.transient || !d.sessionId) throw e
        check(await c.from('discomfort_reports').upsert({ ...row, session_id: null }, { onConflict: 'id', ignoreDuplicates: true }))
      }
    },
    remove: async (c, id) => {
      check(await c.from('discomfort_reports').delete().eq('id', id))
    },
    download: async (c, uid) => {
      const r = check(await c.from('discomfort_reports').select('id,session_id,kind,body_area,severity,started,notes,reported_via,reported_at').eq('user_id', uid).order('reported_at', { ascending: false }).limit(LIMIT))
      return { items: ((r.data ?? []) as Row[]).map(fromRow), complete: (r.data ?? []).length < LIMIT }
    },
  },
  (d) => d.at,
)
export const newReport = (d: Omit<DiscomfortReport, 'id' | 'at'>): DiscomfortReport => ({ ...d, notes: d.notes.slice(0, 500), bodyArea: d.bodyArea.slice(0, 40), id: newId(), at: new Date().toISOString() })
