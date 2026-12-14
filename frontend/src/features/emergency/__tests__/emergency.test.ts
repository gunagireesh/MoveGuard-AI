import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildEmergencyMessage, formatEventTime, isAppleMobile, smsLink, telLink, EMERGENCY_NUMBERS } from '../emergencyMessage'
import { notifyContact } from '../notify'
import { DEFAULT_PROFILE, type Profile } from '../../profile/profileStore'
import type { BackendStatus } from '../../../lib/api'

const TEST_PHONE = '+919000000001' // test number: requests below go to a mocked fetch, nothing is sent

function profile(over: Partial<Profile> = {}, verified = true, consent = true): Profile {
  return {
    ...DEFAULT_PROFILE,
    userName: 'Test User',
    contact: {
      name: 'Test Contact',
      relationship: 'Friend',
      countryCode: '+91',
      number: '9000000001',
      phone: TEST_PHONE,
      verification: verified ? { status: 'verified', token: 'signed-token', verifiedAt: '2026-12-14T00:00:00Z' } : { status: 'unverified' },
      savedAt: '2026-12-14T00:00:00Z',
    },
    consents: { ...DEFAULT_PROFILE.consents, contactInEmergency: consent, shareLocation: true },
    ...over,
  }
}
const smsOn: BackendStatus = { reachable: true, ai: { available: false, provider: null, model: null }, sms: { available: true, provider: 'mock', test_mode: true } }
const smsOff: BackendStatus = { ...smsOn, sms: { available: false, provider: null, test_mode: false } }
const LOC = { status: 'ok' as const, loc: { lat: 13.0827, lng: 80.2707 }, accuracyM: 20 }
const NOLOC = { status: 'denied' as const }
const base = { reason: 'manual_sos' as const, eventTime: '14 Dec 2026, 15:03 (UTC+05:30)' }

describe('emergency message', () => {
  it('is clearly automated, names the user and time, and is not an injury claim', () => {
    const m = buildEmergencyMessage('Test User', 'no_response', base.eventTime, null)
    expect(m).toMatch(/^Automated MoveGuard AI alert\./)
    expect(m).toContain('Test User')
    expect(m).toContain(base.eventTime)
    expect(m).toMatch(/possible distress event/)
    expect(m).toMatch(/not a confirmed injury/)
    expect(m).not.toMatch(/maps\.google/)
  })
  it('includes a map link only when a location is given', () => {
    expect(buildEmergencyMessage('A', 'manual_sos', 'now', { lat: 13.0827, lng: 80.2707 })).toContain('https://maps.google.com/?q=13.08270,80.27070')
  })
  it('builds the right phone links', () => {
    expect(EMERGENCY_NUMBERS.map((n) => telLink(n.number))).toEqual(['tel:112', 'tel:108'])
    expect(smsLink(TEST_PHONE, 'a b&c', false)).toBe('sms:+919000000001?body=a%20b%26c')
    expect(smsLink(TEST_PHONE, 'a b&c', true)).toBe('sms:+919000000001&body=a%20b%26c')
  })
  it('detects iPhone and iPad (including iPadOS desktop mode) for the SMS link format', () => {
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 })).toBe(true)
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 })).toBe(true)
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 })).toBe(false)
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)', maxTouchPoints: 5 })).toBe(false)
    expect(isAppleMobile(undefined)).toBe(false)
  })
  it('formats the event time with a UTC offset the server accepts', () => {
    expect(formatEventTime(new Date())).toMatch(/^\d{1,2} \w{3,4} \d{4}, \d{2}:\d{2} \(UTC[+-]\d{2}:\d{2}\)$/)
  })
})

describe('notifyContact', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('does nothing without a contact or consent', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    expect((await notifyContact({ ...base, profile: { ...profile(), contact: null }, location: LOC, backend: smsOn })).status).toBe('no_contact')
    expect((await notifyContact({ ...base, profile: profile({}, true, false), location: LOC, backend: smsOn })).status).toBe('no_consent')
    expect(f).not.toHaveBeenCalled()
  })

  it('never sends in a practice run', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    expect((await notifyContact({ ...base, profile: profile(), location: LOC, backend: smsOn, practice: true })).status).toBe('practice')
    expect(f).not.toHaveBeenCalled()
  })

  it('offers a pre-filled SMS (not sent) when server SMS is unavailable', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    const o = await notifyContact({ ...base, profile: profile(), location: NOLOC, backend: smsOff })
    expect(o.status).toBe('manual_sms')
    expect(o.message).toMatch(/NOT sent/)
    expect(o.smsHref).toMatch(/^sms:\+919000000001\?body=Automated%20MoveGuard/)
    expect(o.locationIncluded).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })

  it('does not auto-send to an unverified contact', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    const o = await notifyContact({ ...base, profile: profile({}, false), location: LOC, backend: smsOn })
    expect(o.status).toBe('manual_sms')
    expect(o.reason).toMatch(/not been verified/)
    expect(f).not.toHaveBeenCalled()
  })

  it('reports test mode honestly and sends location only with permission', async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'mock_not_sent', attempts: 1 }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    const o = await notifyContact({ ...base, profile: profile(), location: LOC, backend: smsOn })
    expect(o.status).toBe('mock_not_sent')
    expect(o.message).toMatch(/TEST MODE/)
    const body = JSON.parse(f.mock.calls[0][1].body as string)
    expect(body).toMatchObject({ phone: TEST_PHONE, token: 'signed-token', reason: 'manual_sos', location: { lat: 13.0827, lng: 80.2707 } })
    await notifyContact({ ...base, profile: profile(), location: NOLOC, backend: smsOn })
    expect(JSON.parse(f.mock.calls[1][1].body as string).location).toBeNull()
  })

  it('never claims delivery for a real provider', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'accepted_by_provider', attempts: 1 }), { status: 200 })))
    const o = await notifyContact({ ...base, profile: profile(), location: NOLOC, backend: smsOn })
    expect(o.status).toBe('accepted_by_provider')
    expect(o.message).toMatch(/Delivery is not confirmed/)
  })

  it('reports provider failure and keeps the manual SMS fallback', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'failed', attempts: 3 }), { status: 502 })))
    const o = await notifyContact({ ...base, profile: profile(), location: NOLOC, backend: smsOn })
    expect(o.status).toBe('failed')
    expect(o.message).toMatch(/after 3 attempts/)
    expect(o.smsHref).toBeTruthy()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    expect((await notifyContact({ ...base, profile: profile(), location: NOLOC, backend: smsOn })).message).toMatch(/server did not respond/)
  })

  it('falls back to manual SMS when the server rejects the verification', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'unverified' }), { status: 403 })))
    const o = await notifyContact({ ...base, profile: profile(), location: NOLOC, backend: smsOn })
    expect(o.status).toBe('manual_sms')
    expect(o.reason).toMatch(/verify the number again/)
  })
})
