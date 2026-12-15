import { useState } from 'react'
import { Siren } from 'lucide-react'
import { DISCOMFORT_KINDS, discomfort, isUrgent, newReport, SEVERITIES, STARTED, type DiscomfortKind, type DiscomfortReport } from '../../features/assist/discomfort'
import { useAuth } from '../../features/auth/authContext'
import { useEmergency } from '../../features/emergency/emergencyContext'
import { useProfile } from '../../features/profile/profileStore'
import { useT } from '../../i18n'
import Button from '../ui/Button'
import Choice from '../ui/Choice'
import Dialog from '../ui/Dialog'

interface Props {
  via: DiscomfortReport['via']
  sessionId?: string | null
  /** Set during a workout: offers to end or continue it. */
  workout?: { end: () => void; resume: () => void }
  onClose: () => void
}

/** Report discomfort: what, how bad, since when. Saves it, gives fixed advice and offers to tell the contact. */
export default function AssistDialog({ via, sessionId = null, workout, onClose }: Props) {
  const t = useT()
  const { contact, consents } = useProfile()
  const { openHelp } = useEmergency()
  const { status } = useAuth()
  const [kind, setKind] = useState<DiscomfortKind | null>(null)
  const [severity, setSeverity] = useState<DiscomfortReport['severity'] | null>(null)
  const [started, setStarted] = useState<DiscomfortReport['started']>('now')
  const [bodyArea, setArea] = useState('')
  const [notes, setNotes] = useState('')
  const [saved, setSaved] = useState<DiscomfortReport | null>(null)
  const [failed, setFailed] = useState(false)
  const [asking, setAsking] = useState(false)

  const save = () => {
    if (!kind || !severity) return
    const r = newReport({ sessionId, kind, severity, started, bodyArea: bodyArea.trim(), notes: notes.trim(), via })
    if (discomfort.put(r)) setSaved(r)
    else setFailed(true)
  }
  const close = () => {
    onClose()
    if (saved || !workout) return
    workout.resume()
  }
  const sos = (
    <button type="button" className="em-btn em-btn--help" onClick={() => { onClose(); openHelp('manual_sos') }}>
      <Siren size={20} aria-hidden="true" /> SOS
    </button>
  )

  if (saved) {
    const urgent = isUrgent(saved)
    return (
      <Dialog title={t('as.saved')} onClose={onClose}>
        <p className={`advice ${urgent ? 'advice--urgent' : ''}`} role="alert">{t(urgent ? 'as.urgentAdvice' : 'as.restAdvice')}</p>
        {urgent && sos}
        {contact && consents.contactInEmergency && consents.contactOnDiscomfort &&
          (asking ? (
            <div className="stack">
              <p>{t('as.tellAsk', { name: contact.name })}</p>
              <div className="row">
                <Button onClick={() => { onClose(); openHelp('discomfort_report') }}>{t('c.yes')}</Button>
                <Button variant="secondary" onClick={() => setAsking(false)}>{t('c.no')}</Button>
              </div>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => setAsking(true)}>{t('as.tell', { name: contact.name })}</Button>
          ))}
        {status === 'signed-in' && <p className="note">{t('as.caregivers')}</p>}
        {workout ? (
          <div className="stack">
            <Button onClick={() => { onClose(); workout.end() }}>{t('as.endWorkout')}</Button>
            {!urgent && <Button variant="secondary" onClick={() => { onClose(); workout.resume() }}>{t('as.continue')}</Button>}
          </div>
        ) : (
          <Button onClick={onClose}>{t('c.done')}</Button>
        )}
      </Dialog>
    )
  }

  return (
    <Dialog title={t('as.title')} onClose={close}>
      {workout && <p className="note">{t('as.intro')}</p>}
      <Choice big label={t('as.title')} value={kind} onChange={setKind} options={DISCOMFORT_KINDS.map((k) => ({ value: k, label: t(`as.${k}`) }))} />
      {kind && (
        <>
          <p className="field__label">{t('as.severity')}</p>
          <Choice label={t('as.severity')} value={severity} onChange={setSeverity} options={SEVERITIES.map((k) => ({ value: k, label: t(`as.${k}`) }))} />
          <p className="field__label">{t('as.started')}</p>
          <Choice label={t('as.started')} value={started} onChange={setStarted} options={STARTED.map((k) => ({ value: k, label: t(`as.s.${k}`) }))} />
          <label className="field">
            <span className="field__label">{t('as.where')} ({t('c.optional')})</span>
            <input className="input" value={bodyArea} maxLength={40} onChange={(e) => setArea(e.target.value)} />
          </label>
          <label className="field">
            <span className="field__label">{t('c.notes')} ({t('c.optional')})</span>
            <textarea className="input" rows={2} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </>
      )}
      {failed && <p className="note note--bad" role="alert">{t('c.failed')}</p>}
      <div className="row">
        <Button onClick={save} disabled={!kind || !severity}>{t('as.save')}</Button>
        {sos}
      </div>
    </Dialog>
  )
}
