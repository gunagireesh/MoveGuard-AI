import { useEffect, useRef } from 'react'
import { AlertTriangle, MapPin, MessageSquare, Phone, ShieldCheck, X } from 'lucide-react'
import { mapLink, telLink, type EmergencyReason } from '../../features/emergency/emergencyMessage'
import { LOCATION_TEXT } from '../../features/emergency/location'
import { maskPhone } from '../../features/profile/phone'
import { useProfile } from '../../features/profile/profileStore'
import { say } from '../../features/voice/speech'
import { useT, type Key } from '../../i18n'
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

/** Fixed, translated texts only. Nothing on this screen is ever written by an AI. */
const REASON_TITLE: Record<EmergencyReason, Key> = {
  manual_sos: 'em.sosTitle',
  user_requested_help: 'em.askedTitle',
  no_response: 'em.noAnswerTitle',
  discomfort_report: 'em.discomfortTitle',
}
const NUMBERS: { number: string; label: Key; detail: Key }[] = [
  { number: '112', label: 'em.call112', detail: 'em.d112' },
  { number: '108', label: 'em.call108', detail: 'em.d108' },
]

export default function EmergencyOverlay({ screen, now, onOkay, onNeedHelp, onNotify, onCancelGrace, onAction, onClose }: Props) {
  const t = useT()
  const profile = useProfile()
  const okRef = useRef<HTMLButtonElement>(null)
  const helpRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (screen.kind === 'checkin') {
      okRef.current?.focus()
      say('em.okay', undefined, { interrupt: true }) // spoken too: the person may not see the screen
    } else helpRef.current?.focus()
  }, [screen.kind])

  if (screen.kind === 'checkin') {
    const left = Math.max(0, Math.ceil((screen.deadline - now) / 1000))
    const total = Math.round((screen.deadline - screen.startedAt) / 1000)
    const auto = profile.contact && profile.consents.contactInEmergency && profile.consents.autoNotifyOnNoResponse
    return (
      <div className="emergency" role="alertdialog" aria-modal="true" aria-labelledby="checkin-title" aria-describedby="checkin-desc">
        <div className="emergency__panel emergency__panel--checkin">
          {screen.practice && <p className="emergency__practice">{t('em.practice')}</p>}
          <AlertTriangle size={40} className="emergency__icon" aria-hidden="true" />
          <h2 id="checkin-title" className="emergency__title">{t('em.okay')}</h2>
          <p id="checkin-desc" className="emergency__text">{t('em.false')}</p>
          <div className="emergency__countdown" role="timer">
            <span className="emergency__count">{left}</span>
            <span>{t('em.seconds')}</span>
            <div className="emergency__bar">
              <div className="emergency__bar-fill" style={{ width: `${total > 0 ? (left / total) * 100 : 0}%` }} />
            </div>
          </div>
          <div className="emergency__choices">
            <button ref={okRef} type="button" className="em-btn em-btn--ok" onClick={onOkay}>
              {t('em.imOkay')}
            </button>
            <button type="button" className="em-btn em-btn--help" onClick={onNeedHelp}>
              {t('em.needHelp')}
            </button>
          </div>
          <p className="emergency__small">{screen.practice ? t('em.ifNo.practice') : auto ? t('em.ifNo.contact', { name: profile.contact!.name }) : t('em.ifNo.off')}</p>
        </div>
      </div>
    )
  }

  const s = screen
  const contact = profile.contact
  const name = contact?.name ?? ''
  const graceLeft = Math.max(0, Math.ceil((s.graceUntil - now) / 1000))

  return (
    <div className="emergency" role="alertdialog" aria-modal="true" aria-labelledby="help-title">
      <div className="emergency__panel emergency__panel--help" ref={helpRef} tabIndex={-1}>
        <header className="emergency__head">
          <h2 id="help-title" className="emergency__title">{t(REASON_TITLE[s.reason])}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('c.close')}>
            <X size={20} />
          </button>
        </header>
        {s.practice && <p className="emergency__practice">{t('em.practice')}</p>}

        <section className="emergency__section">
          <p className="emergency__label">{t('em.call')}</p>
          <div className="emergency__calls">
            {NUMBERS.map((n) => (
              <a key={n.number} className="em-call em-call--service" href={telLink(n.number)} onClick={() => onAction(`Opened the phone dialer for ${n.number}`)}>
                <Phone size={22} aria-hidden="true" />
                <span className="em-call__label">{t(n.label)}</span>
                <span className="em-call__detail">{t(n.detail)}</span>
              </a>
            ))}
            {contact && (
              <a className="em-call em-call--contact" href={telLink(contact.phone)} onClick={() => onAction(`Opened the phone dialer for ${contact.name}`)}>
                <Phone size={22} aria-hidden="true" />
                <span className="em-call__label">{t('em.callName', { name })}</span>
                <span className="em-call__detail">{maskPhone(contact.phone)}</span>
              </a>
            )}
          </div>
          <p className="emergency__small">{t('em.dialer')}</p>
        </section>

        <section className="emergency__section" aria-live="polite">
          <p className="emergency__label">{t('em.contact')}</p>
          {!contact ? (
            <p className="emergency__text">{t('em.noContact')}</p>
          ) : !profile.consents.contactInEmergency ? (
            <p className="emergency__text">{t('em.noConsent', { name })}</p>
          ) : s.autoNotify === 'grace' ? (
            <div className="em-status em-status--pending">
              <p>{t('em.alerting', { name, n: graceLeft })}</p>
              <div className="em-row">
                <button type="button" className="btn btn--primary" onClick={onNotify}>
                  {t('em.alertNow')}
                </button>
                <button type="button" className="btn btn--secondary" onClick={onCancelGrace}>
                  {t('em.dontAlert')}
                </button>
              </div>
            </div>
          ) : s.notifying ? (
            <div className="em-status em-status--pending">
              <p>{t('em.sending')}</p>
            </div>
          ) : s.notify ? (
            <div className={`em-status em-status--${s.notify.status === 'accepted_by_provider' ? 'ok' : s.notify.status === 'failed' ? 'bad' : 'warn'}`}>
              <p>
                <strong>{t(`em.st.${s.notify.status}`)}</strong>
              </p>
              {s.notify.smsHref && s.notify.status !== 'accepted_by_provider' && (
                <a className="btn btn--primary em-sms" href={s.notify.smsHref} onClick={() => onAction(`Opened the SMS app with a pre-filled alert to ${contact.name} (sent only if you pressed Send)`)}>
                  <MessageSquare size={18} aria-hidden="true" />
                  <span>{t('em.openSms')}</span>
                </a>
              )}
              {s.notify.status === 'failed' && (
                <button type="button" className="btn btn--secondary" onClick={onNotify}>
                  {t('c.retry')}
                </button>
              )}
            </div>
          ) : (
            <div className="em-status em-status--warn">
              <p>{t('em.notAlerted', { name })}</p>
              <button type="button" className="btn btn--primary" onClick={onNotify}>
                {t('em.alert', { name })}
              </button>
            </div>
          )}
        </section>

        {s.location?.status === 'ok' && (
          <p className="emergency__text">
            <MapPin size={16} aria-hidden="true" /> {t('em.location')}:{' '}
            <a href={mapLink(s.location.loc)} target="_blank" rel="noreferrer">
              {t('em.map')}
            </a>
          </p>
        )}

        <details className="emergency__section">
          <summary className="emergency__label">{t('em.did')}</summary>
          <ul className="emergency__log">
            {s.actions.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
            {s.location && <li>{LOCATION_TEXT[s.location.status]}</li>}
          </ul>
        </details>

        <button type="button" className="em-btn em-btn--ok" onClick={onClose}>
          <ShieldCheck size={18} aria-hidden="true" /> {t('em.close')}
        </button>
      </div>
    </div>
  )
}
