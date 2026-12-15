import { useState } from 'react'
import { MapPin, Pencil, Siren, Trash2, UserPlus } from 'lucide-react'
import ContactForm from '../components/profile/ContactForm'
import ContactVerification from '../components/profile/ContactVerification'
import BackLink from '../components/ui/BackLink'
import Button from '../components/ui/Button'
import StatusBadge from '../components/ui/StatusBadge'
import Switch from '../components/ui/Switch'
import { useEmergency } from '../features/emergency/emergencyContext'
import { readEmergencyLog } from '../features/emergency/emergencyLog'
import { getLocation, LOCATION_TEXT } from '../features/emergency/location'
import { maskPhone } from '../features/profile/phone'
import { LIMITS, removeContact, updateConsents, updateProfile, updateSettings, useProfile } from '../features/profile/profileStore'
import { useBackendStatus } from '../lib/useBackendStatus'
import { formatDateTime, useT } from '../i18n'

export default function Safety() {
  const t = useT()
  const profile = useProfile()
  const { contact, consents, settings } = profile
  const { status: backend, checked } = useBackendStatus()
  const emergency = useEmergency()
  const [editing, setEditing] = useState(false)
  const [locMsg, setLocMsg] = useState<string | null>(null)
  const log = readEmergencyLog()
  const verified = contact?.verification.status === 'verified'

  const testLocation = async () => {
    setLocMsg(t('c.loading'))
    const r = await getLocation(true)
    setLocMsg(LOCATION_TEXT[r.status])
  }

  return (
    <div className="page page--narrow">
      <BackLink to="/profile" />
      <h1 className="h1">{t('sf.title')}</h1>
      <section className="card card--light stack">
        <h2 className="h2">{t('sf.how')}</h2>
        <p>{t('sf.howText')}</p>
        {checked && contact && <p className="note">{t(backend.sms.available && verified ? (backend.sms.test_mode ? 'sf.smsTest' : 'sf.smsAuto') : 'sf.smsManual')}</p>}
      </section>

      <section className="card card--light stack">
        <div className="row row--between">
          <h2 className="h2">{t('em.contact')}</h2>
          {contact && !editing && <StatusBadge status={verified ? 'ready' : 'warning'} label={t(verified ? 'sf.verified' : 'sf.notVerified')} />}
        </div>
        {editing ? (
          <ContactForm existing={contact} onDone={() => setEditing(false)} />
        ) : !contact ? (
          <Button icon={<UserPlus size={20} aria-hidden="true" />} onClick={() => setEditing(true)}>{t('sf.contactAdd')}</Button>
        ) : (
          <>
            <p className="lead">{contact.name}<br /><small>{t(`cf.r.${contact.relationship as 'Other'}`)} · {maskPhone(contact.phone)}</small></p>
            <ContactVerification contact={contact} userName={profile.userName} backend={backend} />
            <div className="row">
              <Button variant="secondary" icon={<Pencil size={18} aria-hidden="true" />} onClick={() => setEditing(true)}>{t('c.edit')}</Button>
              <Button variant="secondary" icon={<Trash2 size={18} aria-hidden="true" />} onClick={() => window.confirm(t('sf.removeAsk')) && removeContact()}>{t('c.remove')}</Button>
            </div>
          </>
        )}
        <label className="field">
          <span className="field__label">{t('sf.alertName')}</span>
          <input className="input" value={profile.userName} maxLength={40} autoComplete="given-name" onChange={(e) => updateProfile((p) => ({ ...p, userName: e.target.value.replace(/[<>{}]/g, '') }))} />
        </label>
      </section>

      <section className="card card--light stack">
        <h2 className="h2">{t('pv.consents')}</h2>
        <Switch label={t('sf.allowContact')} disabled={!contact} checked={consents.contactInEmergency} onChange={(on) => updateConsents({ contactInEmergency: on })} />
        <Switch label={t('sf.allowLocation')} disabled={!contact} checked={consents.shareLocation} onChange={(on) => updateConsents({ shareLocation: on })} />
        <Switch label={t('sf.allowAuto')} hint={t('sf.autoHint')} disabled={!consents.contactInEmergency} checked={consents.autoNotifyOnNoResponse} onChange={(on) => updateConsents({ autoNotifyOnNoResponse: on })} />
        <Switch label={t('sf.allowDiscomfort')} disabled={!consents.contactInEmergency} checked={consents.contactOnDiscomfort} onChange={(on) => updateConsents({ contactOnDiscomfort: on })} />
        <div className="row">
          {consents.shareLocation && <Button variant="secondary" icon={<MapPin size={18} aria-hidden="true" />} onClick={() => void testLocation()}>{t('em.location')}</Button>}
          <Button variant="secondary" onClick={() => updateConsents({ contactInEmergency: false, shareLocation: false, autoNotifyOnNoResponse: false, contactOnDiscomfort: false })}>{t('sf.withdraw')}</Button>
        </div>
        {locMsg && <p className="note" role="status">{locMsg}</p>}
      </section>

      <section className="card card--light stack">
        <Switch label={t('sf.fall')} hint={t('sf.fallHint')} checked={settings.distressDetection} onChange={(on) => updateSettings({ distressDetection: on })} />
        <label className="field">
          <span className="field__label">{t('sf.wait')}</span>
          <input className="input" type="number" inputMode="numeric" min={LIMITS.checkInSeconds[0]} max={LIMITS.checkInSeconds[1]} value={settings.checkInSeconds} onChange={(e) => updateSettings({ checkInSeconds: Number(e.target.value) })} />
        </label>
        <Switch label={t('as.gesture')} hint={t('as.gestureHint')} checked={settings.gestureHelp} onChange={(on) => updateSettings({ gestureHelp: on })} />
      </section>

      <section className="card card--light stack">
        <h2 className="h2">{t('sf.practice')}</h2>
        <div className="row">
          <Button variant="secondary" onClick={() => emergency.startCheckIn('Practice run: this is what the safety check-in looks like.', { practice: true })}>{t('sf.practiceCheck')}</Button>
          <Button variant="secondary" icon={<Siren size={18} aria-hidden="true" />} onClick={() => emergency.openHelp('manual_sos', { practice: true })}>{t('sf.practiceSos')}</Button>
        </div>
      </section>

      <details className="card card--light fold">
        <summary>{t('sf.history')}</summary>
        {log.length === 0 ? <p className="note">{t('sf.nothing')}</p> : (
          <ul className="em-history" lang="en">
            {log.map((e) => (
              <li key={e.at}>
                <p><strong>{formatDateTime(e.at)}</strong> · {e.trigger.replace('_', ' ')} · {e.outcome}</p>
                <p className="note">{e.actions.join('. ')}</p>
              </li>
            ))}
          </ul>
        )}
      </details>
    </div>
  )
}
