import { apiPost, type BackendStatus } from '../../lib/api'
import type { Profile } from '../profile/profileStore'
import { buildEmergencyMessage, smsLink, type EmergencyReason } from './emergencyMessage'
import type { LocationResult } from './location'

/**
 * What actually happened when MoveGuard tried to alert the emergency contact. Never claims
 * delivery: "accepted" only means the SMS provider accepted the message.
 */
export type NotifyStatus =
  | 'no_contact' // no emergency contact saved
  | 'no_consent' // user has not agreed that the contact may be notified
  | 'practice' // practice run: nobody alerted
  | 'accepted_by_provider' // real SMS accepted by the provider (delivery not confirmed)
  | 'mock_not_sent' // test mode: the server's mock provider recorded it, nothing was sent
  | 'failed' // provider error after retries
  | 'manual_sms' // automatic SMS not possible: pre-filled SMS offered; the user must press Send

export interface NotifyOutcome {
  status: NotifyStatus
  message: string
  smsHref?: string
  attempts?: number
  /** Why automatic SMS was not used, for manual_sms. */
  reason?: string
  locationIncluded: boolean
}

interface NotifyResponse {
  status?: string
  attempts?: number
  message?: string
}

export async function notifyContact(args: {
  profile: Profile
  reason: EmergencyReason
  eventTime: string
  location: LocationResult
  backend: BackendStatus
  practice?: boolean
}): Promise<NotifyOutcome> {
  const { profile, reason, eventTime, location, backend, practice } = args
  const c = profile.contact
  const loc = location.status === 'ok' ? location.loc : null
  if (!c) return { status: 'no_contact', message: 'No emergency contact is saved.', locationIncluded: false }
  if (!profile.consents.contactInEmergency) return { status: 'no_consent', message: 'You have not allowed MoveGuard to notify your emergency contact.', locationIncluded: false }
  const text = buildEmergencyMessage(profile.userName, reason, eventTime, loc)
  const smsHref = smsLink(c.phone, text)
  if (practice) return { status: 'practice', message: 'Practice run: nobody was alerted.', smsHref: undefined, locationIncluded: loc !== null }

  const token = c.verification.status === 'verified' ? c.verification.token : undefined
  if (!backend.sms.available || !token) {
    const why = !backend.reachable ? 'the MoveGuard server could not be reached' : !backend.sms.available ? 'automatic SMS is not set up on the server' : 'this contact’s number has not been verified'
    return { status: 'manual_sms', message: 'An SMS was NOT sent automatically.', reason: why, smsHref, locationIncluded: loc !== null }
  }

  const res = await apiPost<NotifyResponse>(
    '/api/emergency/notify',
    {
      phone: c.phone,
      token,
      user_name: profile.userName,
      reason,
      event_time: eventTime,
      location: loc ? { lat: loc.lat, lng: loc.lng, accuracy_m: location.status === 'ok' ? location.accuracyM : null } : null,
    },
    30000,
  )
  const s = res.data?.status
  if (res.ok && s === 'accepted_by_provider') return { status: s, message: `Alert SMS accepted by the SMS provider for ${c.name}. Delivery is not confirmed.`, attempts: res.data?.attempts, smsHref, locationIncluded: loc !== null }
  if (res.ok && s === 'mock_not_sent') return { status: s, message: 'TEST MODE: the server recorded the alert but no SMS was sent.', attempts: res.data?.attempts, smsHref, locationIncluded: loc !== null }
  if (s === 'unverified') return { status: 'manual_sms', message: 'An SMS was NOT sent automatically.', reason: 'the server no longer accepts this contact’s verification (verify the number again)', smsHref, locationIncluded: loc !== null }
  if (s === 'not_configured') return { status: 'manual_sms', message: 'An SMS was NOT sent automatically.', reason: 'automatic SMS is not set up on the server', smsHref, locationIncluded: loc !== null }
  return {
    status: 'failed',
    message: res.status === 0 ? 'The alert could not be sent: the server did not respond.' : res.status === 429 ? 'The alert was not sent: too many alerts in a short time.' : `The alert could not be sent${res.data?.attempts ? ` after ${res.data.attempts} attempts` : ''}.`,
    attempts: res.data?.attempts,
    smsHref,
    locationIncluded: loc !== null,
  }
}
