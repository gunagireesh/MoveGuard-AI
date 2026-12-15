/** Emergency alert text. Kept in step with backend/app/emergency_message.py. */
export type EmergencyReason = 'manual_sos' | 'user_requested_help' | 'no_response' | 'discomfort_report'

export const REASON_TEXT: Record<EmergencyReason, string> = {
  manual_sos: 'pressed the SOS button in the app',
  user_requested_help: 'said they need help after a possible distress event during exercise',
  no_response: 'did not respond to a safety check after a possible distress event during exercise',
  discomfort_report: 'reported discomfort during exercise and asked the app to tell you',
}

export interface LatLng {
  lat: number
  lng: number
}

/** e.g. "14 Dec 2026, 15:03 (UTC+05:30)" — the format the backend accepts. */
export function formatEventTime(d: Date): string {
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const abs = Math.abs(off)
  return `${date}, ${time} (UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')})`
}

export function mapLink(loc: LatLng): string {
  return `https://maps.google.com/?q=${loc.lat.toFixed(5)},${loc.lng.toFixed(5)}`
}

export function buildEmergencyMessage(userName: string, reason: EmergencyReason, eventTime: string, loc: LatLng | null): string {
  const who = userName.trim() || 'A MoveGuard AI user'
  const lines = ['Automated MoveGuard AI alert.', `${who} ${REASON_TEXT[reason]} at ${eventTime}.`, 'This is not a confirmed injury. Please try to contact them now.']
  if (loc) lines.push(`Location shared with their permission: ${mapLink(loc)}`)
  lines.push('If you cannot reach them and think it is an emergency, call 112.')
  return lines.join(' ')
}

/** True on iPhone / iPad (iPadOS reports a Mac user agent, so touch support is checked too). */
export function isAppleMobile(nav: { userAgent?: string; maxTouchPoints?: number } | undefined = typeof navigator === 'undefined' ? undefined : navigator): boolean {
  if (!nav?.userAgent) return false
  if (/iPhone|iPad|iPod/i.test(nav.userAgent)) return true
  return /Macintosh/i.test(nav.userAgent) && (nav.maxTouchPoints ?? 0) > 1
}

/**
 * sms: link that opens the phone's SMS app with the text filled in. The user must press Send.
 * Android expects `?body=`; iOS Messages expects `&body=` (with `?body=` it may put the text in the To field).
 */
export function smsLink(phone: string, body: string, ios: boolean = isAppleMobile()): string {
  return `sms:${phone}${ios ? '&' : '?'}body=${encodeURIComponent(body)}`
}

export const EMERGENCY_NUMBERS = [
  { number: '112', label: 'Call 112', detail: 'India nationwide emergency response' },
  { number: '108', label: 'Call 108', detail: 'Ambulance (Tamil Nadu emergency service)' },
] as const

export const telLink = (number: string) => `tel:${number}`
