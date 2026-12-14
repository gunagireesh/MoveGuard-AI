import { useState } from 'react'
import { apiPost, type BackendStatus } from '../../lib/api'
import { markContactVerified, type EmergencyContact } from '../../features/profile/profileStore'

interface StartRes {
  status?: string
  test_mode?: boolean
  message?: string
}
interface CheckRes {
  verified?: boolean
  token?: string
  message?: string
}

/**
 * Verifies the contact's number with a one-time code sent by SMS to the contact.
 * Only offered when the server has an SMS provider. A contact is never shown as verified otherwise.
 */
export default function ContactVerification({ contact, userName, backend }: { contact: EmergencyContact; userName: string; backend: BackendStatus }) {
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (contact.verification.status === 'verified') {
    return (
      <p className="em-status em-status--ok">
        Verified on {new Date(contact.verification.verifiedAt ?? '').toLocaleDateString()}: {contact.name} entered the code sent to this number.
      </p>
    )
  }

  if (!backend.sms.available) {
    return (
      <div className="em-status em-status--warn">
        <p>
          <strong>Not verified.</strong> Number verification needs an SMS service on the MoveGuard server, and {backend.reachable ? 'none is configured' : 'the server could not be reached'}.
          Until it is verified, MoveGuard cannot send alerts automatically; in an emergency it offers a pre-filled SMS that you send yourself. Please tell {contact.name} that you
          have listed them.
        </p>
      </div>
    )
  }

  const send = async () => {
    setBusy(true)
    setMsg(null)
    const r = await apiPost<StartRes>('/api/contacts/verify/start', { phone: contact.phone, user_name: userName.replace(/[^\w .,'-]/g, '').slice(0, 40) })
    setBusy(false)
    if (r.ok) {
      setSent(true)
      setMsg(r.data?.test_mode ? 'TEST MODE: no SMS was sent. The code is only in the server log.' : `Code sent to ${contact.name}. Ask them for it (it expires in 10 minutes).`)
    } else setMsg(r.data?.message ?? 'The code could not be sent. Try again later.')
  }

  const check = async () => {
    setBusy(true)
    const r = await apiPost<CheckRes>('/api/contacts/verify/check', { phone: contact.phone, code: code.trim() })
    setBusy(false)
    if (r.ok && r.data?.verified && r.data.token) {
      markContactVerified(contact.phone, r.data.token)
      setMsg(null)
    } else setMsg(r.data?.message ?? 'Verification failed.')
  }

  return (
    <div className="em-status em-status--warn">
      <p>
        <strong>Not verified yet.</strong> We send a 6-digit code by SMS to {contact.name}. When they tell you the code, it confirms the number is right and that they agreed to be
        your contact.
      </p>
      {backend.sms.test_mode && <p className="field__error">The server is in TEST MODE: verification codes are not really sent.</p>}
      <div className="em-row">
        <button type="button" className="btn btn--secondary" onClick={() => void send()} disabled={busy}>
          <span>{sent ? 'Send a new code' : 'Send verification code'}</span>
        </button>
        {sent && (
          <>
            <input className="input input--code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Verification code" placeholder="6-digit code" />
            <button type="button" className="btn btn--primary" onClick={() => void check()} disabled={busy || code.length !== 6}>
              <span>Verify</span>
            </button>
          </>
        )}
      </div>
      {msg && <p className="metric__note">{msg}</p>}
    </div>
  )
}
