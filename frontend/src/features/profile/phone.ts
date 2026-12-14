/** Phone number validation. Kept in step with backend/app/phone.py. */

export const COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)' },
  { code: '+1', label: 'USA / Canada (+1)' },
  { code: '+44', label: 'United Kingdom (+44)' },
  { code: '+61', label: 'Australia (+61)' },
  { code: '+65', label: 'Singapore (+65)' },
  { code: '+971', label: 'UAE (+971)' },
] as const

/** Returns +<country><number> (E.164) or null when the format is not valid. */
export function normalizePhone(countryCode: string, number: string): string | null {
  let cc = countryCode.trim().replace(/\s/g, '')
  if (!cc.startsWith('+')) cc = `+${cc}`
  if (!/^\+[1-9]\d{0,3}$/.test(cc)) return null
  let digits = number.replace(/[\s\-().]/g, '')
  if (!/^\d+$/.test(digits)) return null
  if (cc === '+91') {
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
    if (!/^[6-9]\d{9}$/.test(digits)) return null
  } else if (digits.length < 6 || digits.length > 12) {
    return null
  }
  const full = cc + digits
  const n = full.length - 1
  return n >= 8 && n <= 15 ? full : null
}

export function phoneError(countryCode: string, number: string): string | null {
  if (!number.trim()) return 'Enter a mobile number.'
  if (normalizePhone(countryCode, number)) return null
  if (countryCode === '+91') return 'Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.'
  return 'Enter a valid mobile number (digits only, without the country code).'
}

/** For display: keep the country code and the last 3 digits. */
export function maskPhone(e164: string): string {
  if (e164.length < 7) return '•••'
  return `${e164.slice(0, 3)} ${'•'.repeat(e164.length - 6)}${e164.slice(-3)}`
}
