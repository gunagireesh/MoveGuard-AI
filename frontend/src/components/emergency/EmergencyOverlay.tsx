import { useEffect, useRef } from 'react'
import { AlertTriangle, MapPin, MessageSquare, Phone, ShieldCheck, X } from 'lucide-react'
import { EMERGENCY_NUMBERS, mapLink, telLink } from '../../features/emergency/emergencyMessage'
import { LOCATION_TEXT } from '../../features/emergency/location'
import { maskPhone } from '../../features/profile/phone'
import { useProfile } from '../../features/profile/profileStore'
import type { Screen } from './EmergencyProvider'

interface Props {
  screen: Exclude<Screen, { kind: 'idle' }>
  now: number
  onOkay: () => void
  onNeedHelp: () => void
  onNotify: () => void
  onCancelGrace: () => void
  onAction: (text: string) => void
  onClose: () => void
}

const REASON_TITLE = {
  manual_sos: 'SOS: emergency options',
  user_requested_help: 'You asked for help',
  no_response: 'No answer to the safety check',
} as const

export default function EmergencyOverlay({ screen, now, onOkay, onNeedHelp, onNotify, onCancelGrace, onAction, onClose }: Props) {
  const profile = useProfile()
  const okRef = useRef<HTMLButtonElement>(null)
  const helpRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (screen.kind === 'checkin') okRef.current?.focus()
    else helpRef.current?.focus()
  }, [screen.kind])

  if (screen.kind === 'checkin') {
    const left = Math.max(0, Math.ceil((screen.deadline - now) / 1000))
    const total = Math.round((screen.deadline - screen.startedAt) / 1000)
    return (
      <div className="emergency" role="alertdialog" aria-modal="true" aria-labelledby="checkin-title" aria-describedby="checkin-desc">
        <div className="emergency__panel emergency__panel--checkin">
          {screen.practice && <p className="emergency__practice">PRACTICE: nothing will be sent</p>}
          <AlertTriangle size={40} className="emergency__icon" aria-hidden="true" />
          <h2 id="checkin-title" className="emergency__title">Are you okay? Do you need assistance?</h2>
          <p id="checkin-desc" className="emergency__text">
            {screen.detail} This can be a false alarm. Your workout is paused.
          </p>
          <div className="emergency__countdown" aria-live="assertive">
            <span className="emergency__count">{left}</span>
            <span>seconds to answer</span>
            <div className="emergency__bar">
              <div className="emergency__bar-fill" style={{ width: `${total > 0 ? (left / total) * 100 : 0}%` }} />
            </div>
          </div>
          <div className="emergency__choices">
            <button ref={okRef} type="button" className="em-btn em-btn--ok" onClick={onOkay}>
              I&apos;m okay — cancel alert
            </button>
            <button type="button" className="em-btn em-btn--help" onClick={onNeedHelp}>
              I need help
            </button>
          </div>
          <p className="emergency__small">
            If you don&apos;t answer:{' '}
            {screen.practice
              ? 'the help screen opens (practice: nobody is alerted).'
              : profile.contact && profile.consents.contactInEmergency && profile.consents.autoNotifyOnNoResponse
                ? `MoveGuard will try to alert ${profile.contact.name}. It will not call emergency services by itself.`
                : 'the help screen opens. Automatic contact alerts are off, and MoveGuard never calls emergency services by itself.'}
          </p>
        </div>
      </div>
    )
  }

  const s = screen
  const contact = profile.contact
  const graceLeft = Math.max(0, Math.ceil((s.graceUntil - now) / 1000))

  return (
    <div className="emergency" role="alertdialog" aria-modal="true" aria-labelledby="help-title">
      <div className="emergency__panel emergency__panel--help" ref={helpRef} tabIndex={-1}>
        <header className="emergency__head">
          <h2 id="help-title" className="emergency__title">{REASON_TITLE[s.reason]}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close emergency screen">
            <X size={20} />
          </button>
        </header>
        {s.practice && <p className="emergency__practice">PRACTICE: nothing is sent. Call buttons still open your dialer, so don&apos;t press them unless you need help.</p>}

        <section className="emergency__section">
          <p className="emergency__label">Call for help</p>
          <div className="emergency__calls">
            {EMERGENCY_NUMBERS.map((n) => (
              <a key={n.number} className="em-call em-call--service" href={telLink(n.number)} onClick={() => onAction(`Opened the phone dialer for ${n.number}`)}>
                <Phone size={22} aria-hidden="true" />
                <span className="em-call__label">{n.label}</span>
                <span className="em-call__detail">{n.detail}</span>
              </a>
            ))}
            {contact && (
              <a className="em-call em-call--contact" href={telLink(contact.phone)} onClick={() => onAction(`Opened the phone dialer for ${contact.name}`)}>
                <Phone size={22} aria-hidden="true" />
                <span className="em-call__label">Call {contact.name}</span>
                <span className="em-call__detail">
                  {contact.relationship} · {maskPhone(contact.phone)}
                </span>
              </a>
            )}
          </div>
          <p className="emergency__small">
            These buttons open your phone&apos;s dialer. The call starts only when you press call there. MoveGuard cannot dispatch an ambulance and cannot confirm a call
            connected. On a computer without phone calling, use a phone.
          </p>
        </section>

        <section className="emergency__section">
          <p className="emergency__label">Emergency contact</p>
          {!contact ? (
            <p className="emergency__text">No emergency contact saved. You can add one in Safety &amp; Settings.</p>
          ) : !profile.consents.contactInEmergency ? (
            <p className="emergency__text">You have not allowed MoveGuard to notify {contact.name}. Use the call button above.</p>
          ) : s.autoNotify === 'grace' ? (
            <div className="em-status em-status--pending">
              <p>
                Alerting {contact.name} in {graceLeft} s…
              </p>
              <div className="em-row">
                <button type="button" className="btn btn--primary" onClick={onNotify}>
                  Alert now
                </button>
                <button type="button" className="btn btn--secondary" onClick={onCancelGrace}>
                  Don&apos;t alert
                </button>
              </div>
            </div>
          ) : s.notifying ? (
            <div className="em-status em-status--pending">
              <p>Contacting the alert service… {profile.consents.shareLocation ? 'Getting your location first.' : ''}</p>
            </div>
          ) : s.notify ? (
            <div className={`em-status em-status--${s.notify.status === 'accepted_by_provider' ? 'ok' : s.notify.status === 'failed' ? 'bad' : 'warn'}`}>
              <p>
                <strong>{s.notify.message}</strong>
                {s.notify.reason ? ` Reason: ${s.notify.reason}.` : ''}
              </p>
              {s.notify.smsHref && s.notify.status !== 'accepted_by_provider' && (
                <a className="btn btn--primary em-sms" href={s.notify.smsHref} onClick={() => onAction(`Opened the SMS app with a pre-filled alert to ${contact.name} (sent only if you pressed Send)`)}>
                  <MessageSquare size={18} aria-hidden="true" />
                  <span>Open SMS app with the alert (you press Send)</span>
                </a>
              )}
              {s.notify.status === 'failed' && (
                <button type="button" className="btn btn--secondary" onClick={onNotify}>
                  Try sending again
                </button>
              )}
            </div>
          ) : (
            <div className="em-status em-status--warn">
              <p>{contact.name} has not been alerted.</p>
              <button type="button" className="btn btn--primary" onClick={onNotify}>
                Alert {contact.name}
              </button>
            </div>
          )}
        </section>

        {s.location && (
          <section className="emergency__section">
            <p className="emergency__label">Location</p>
            <p className="emergency__text">
              <MapPin size={16} aria-hidden="true" /> {LOCATION_TEXT[s.location.status]}
              {s.location.status === 'ok' && (
                <>
                  {' '}
                  (
                  <a href={mapLink(s.location.loc)} target="_blank" rel="noreferrer">
                    view on map
                  </a>
                  {s.location.accuracyM !== null ? `, about ±${Math.round(s.location.accuracyM)} m` : ''}){s.notify?.locationIncluded ? ' — included in the alert.' : '.'}
                </>
              )}
            </p>
          </section>
        )}

        <section className="emergency__section">
          <p className="emergency__label">What MoveGuard has done</p>
          <ul className="emergency__log">
            {s.actions.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </section>

        <button type="button" className="em-btn em-btn--ok" onClick={onClose}>
          <ShieldCheck size={18} aria-hidden="true" /> I&apos;m safe — close
        </button>
      </div>
    </div>
  )
}
