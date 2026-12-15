import { useState } from 'react'
import { apiPost, type BackendStatus } from '../../lib/api'
import { markContactVerified, type EmergencyContact } from '../../features/profile/profileStore'
import { useT } from '../../i18n'
import Button from '../ui/Button'

/**
 * Verifies the contact's number with a one-time code sent by SMS to the contact.
 * Only offered when the server has an SMS provider. A contact is never shown as verified otherwise.
 */
export default function ContactVerification({ contact, userName, backend }: { contact: EmergencyContact; userName: string; backend: BackendStatus }) {
  const t = useT()
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (contact.verification.status === 'verified' || !backend.sms.available) return null

  const send = async () => {
    setBusy(true)
    setMsg(null)
    const r = await apiPost<{ test_mode?: boolean }>('/api/contacts/verify/start', { phone: contact.phone, user_name: userName.replace(/[^\w .,'-]/g, '').slice(0, 40) })
    setBusy(false)
    if (r.ok) setSent(true)
    setMsg(!r.ok ? t('c.failed') : r.data?.test_mode ? t('cf.sentTest') : t('auth.sent'))
  }
  const check = async () => {
    setBusy(true)
    const r = await apiPost<{ verified?: boolean; token?: string }>('/api/contacts/verify/check', { phone: contact.phone, code })
    setBusy(false)
    if (r.ok && r.data?.verified && r.data.token) markContactVerified(contact.phone, r.data.token)
    else setMsg(t('c.failed'))
  }
  return (
    <div className="stack">
      <p className="note">{t('cf.codeWhy', { name: contact.name })}</p>
      <div className="row">
        <Button variant="secondary" onClick={() => void send()} disabled={busy}>{sent ? t('auth.resend') : t('cf.codeSend', { name: contact.name })}</Button>
        {sent && (
          <>
            <input className="input input--code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label={t('cf.code')} />
            <Button onClick={() => void check()} disabled={busy || code.length !== 6}>{t('cf.verify')}</Button>
          </>
        )}
      </div>
      {msg && <p className="note" role="status">{msg}</p>}
    </div>
  )
}
