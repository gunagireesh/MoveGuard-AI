import { currentUid } from '../../lib/localStore'
import { getSupabase } from '../../lib/supabase'
import { maskPhone } from '../profile/phone'
import type { EmergencyReason } from './emergencyMessage'
import type { NotifyOutcome } from './notify'

const STATUS: Partial<Record<NotifyOutcome['status'], string>> = { accepted_by_provider: 'accepted_by_provider', mock_not_sent: 'mock_not_sent', failed: 'failed', manual_sms: 'not_configured' }

/** Keeps what really happened to an alert in the account's notification history. Never delays or blocks the alert itself. */
export async function recordAlert(o: NotifyOutcome, reason: EmergencyReason, phone: string) {
  const c = getSupabase()
  const uid = currentUid()
  const status = STATUS[o.status]
  if (!c || !uid || !status) return
  const { error } = await c.from('notification_history').insert({ user_id: uid, channel: 'sms', kind: reason, recipient: maskPhone(phone), status, detail: `${o.message}${o.reason ? ` (${o.reason})` : ''}`.slice(0, 300) })
  if (error) console.warn('[alert] history not saved:', error.message)
}
