import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryStorage } from '../../../test/memoryStorage'
import { maskPhone, normalizePhone, phoneError } from '../phone'

vi.stubGlobal('localStorage', new MemoryStorage())
const store = await import('../profileStore')

describe('phone validation', () => {
  it('accepts valid Indian mobiles and normalizes them', () => {
    expect(normalizePhone('+91', '98765 43210')).toBe('+919876543210')
    expect(normalizePhone('+91', '098765-43210')).toBe('+919876543210')
    expect(normalizePhone('91', '6123456789')).toBe('+916123456789')
  })
  it('rejects invalid numbers', () => {
    for (const n of ['12345', '5876543210', '98765abc10', '9876543210123', '']) expect(normalizePhone('+91', n), n).toBeNull()
    expect(normalizePhone('+0', '7700900123')).toBeNull()
    expect(normalizePhone('+44', '12')).toBeNull()
    expect(phoneError('+91', '12345')).toMatch(/10-digit/)
    expect(phoneError('+91', '9876543210')).toBeNull()
  })
  it('accepts other countries', () => {
    expect(normalizePhone('+44', '7700 900123')).toBe('+447700900123')
    expect(normalizePhone('+1', '(415) 555-0100')).toBe('+14155550100')
  })
  it('masks numbers for display', () => {
    expect(maskPhone('+919876543210')).toBe('+91 •••••••210')
  })
})

describe('profile store consent rules', () => {
  beforeEach(() => store.resetProfileForTests())
  const contact = { name: 'Test Contact', relationship: 'Friend', countryCode: '+91', number: '9000000001', phone: '+919000000001' }

  it('starts with no contact and no emergency consents', () => {
    const p = store.getProfile()
    expect(p.contact).toBeNull()
    expect(p.consents.contactInEmergency).toBe(false)
    expect(p.consents.autoNotifyOnNoResponse).toBe(false)
    expect(p.settings.checkInSeconds).toBe(15)
  })

  it('saves a contact as unverified and persists it', () => {
    store.saveContact(contact)
    expect(store.getProfile().contact?.verification.status).toBe('unverified')
    expect(localStorage.getItem('moveguard.profile.v1')).toContain('+919000000001')
  })

  it('cannot consent to contact without a contact', () => {
    store.updateConsents({ contactInEmergency: true, autoNotifyOnNoResponse: true })
    expect(store.getProfile().consents.contactInEmergency).toBe(false)
    expect(store.getProfile().consents.autoNotifyOnNoResponse).toBe(false)
  })

  it('auto-notify needs contact consent, and withdrawing consent turns it off', () => {
    store.saveContact(contact)
    store.updateConsents({ autoNotifyOnNoResponse: true })
    expect(store.getProfile().consents.autoNotifyOnNoResponse).toBe(false)
    store.updateConsents({ contactInEmergency: true, autoNotifyOnNoResponse: true, shareLocation: true })
    expect(store.getProfile().consents.autoNotifyOnNoResponse).toBe(true)
    store.updateConsents({ contactInEmergency: false })
    expect(store.getProfile().consents.autoNotifyOnNoResponse).toBe(false)
    expect(store.getProfile().consents.updatedAt).not.toBeNull()
  })

  it('a changed number loses its verification; the same number keeps it', () => {
    store.saveContact(contact)
    store.markContactVerified(contact.phone, 'tok')
    store.saveContact({ ...contact, name: 'Renamed' })
    expect(store.getProfile().contact?.verification.status).toBe('verified')
    store.saveContact({ ...contact, number: '9000000002', phone: '+919000000002' })
    expect(store.getProfile().contact?.verification).toEqual({ status: 'unverified' })
  })

  it('verification for a different number is ignored', () => {
    store.saveContact(contact)
    store.markContactVerified('+919000000009', 'tok')
    expect(store.getProfile().contact?.verification.status).toBe('unverified')
  })

  it('removing the contact withdraws its consents', () => {
    store.saveContact(contact)
    store.updateConsents({ contactInEmergency: true, shareLocation: true, autoNotifyOnNoResponse: true })
    store.removeContact()
    const p = store.getProfile()
    expect(p.contact).toBeNull()
    expect(p.consents).toMatchObject({ contactInEmergency: false, shareLocation: false, autoNotifyOnNoResponse: false })
  })

  it('clamps settings to safe ranges', () => {
    store.updateSettings({ targetReps: 0, checkInSeconds: 1000, restSeconds: 5 })
    expect(store.getProfile().settings).toMatchObject({ targetReps: 1, checkInSeconds: 120, restSeconds: 10 })
  })
})
