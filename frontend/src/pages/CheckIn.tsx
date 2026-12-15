import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Mic, Siren, Square, Trash2 } from 'lucide-react'
import Button from '../components/ui/Button'
import Switch from '../components/ui/Switch'
import { usePerson } from '../features/account/personStore'
import { hasRedFlag, SAFETY_MESSAGES } from '../features/assistant/safety'
import { startMeasuring } from '../features/checkin/acoustic'
import { checkins, removeAcoustic, type Acoustic, type CheckIn as Entry } from '../features/checkin/store'
import { useEmergency } from '../features/emergency/emergencyContext'
import { updateConsents, useProfile } from '../features/profile/profileStore'
import { canListen, listenContinuously, stopSpeaking } from '../features/voice/speech'
import { newId } from '../lib/ids'
import { formatDateTime, useT } from '../i18n'

const SECONDS = 30

export default function CheckIn() {
  const t = useT()
  const { language } = usePerson()
  const { consents } = useProfile()
  const { openHelp } = useEmergency()
  const list = checkins.useItems().map((i) => i.data)
  const [fatigue, setFatigue] = useState<number | null>(null)
  const [exertion, setExertion] = useState<number | null>(null)
  const [discomfortNote, setDiscomfort] = useState('')
  const [comment, setComment] = useState('')
  const [spoke, setSpoke] = useState(false)
  const [acoustic, setAcoustic] = useState<Acoustic | null>(null)
  const [left, setLeft] = useState<number | null>(null)
  const [note, setNote] = useState<'saved' | 'failed' | 'noVoice' | 'noMeasure' | null>(null)
  const stopRef = useRef<(() => void) | null>(null)
  const red = hasRedFlag(`${discomfortNote} ${comment}`)

  useEffect(() => () => stopRef.current?.(), [])

  const speak = async () => {
    setNote(null)
    stopSpeaking()
    // The choice is read now: turning it off later also deletes the numbers.
    const meter = consents.voiceTrends ? await startMeasuring() : null
    let end = () => {}
    const stopListening = listenContinuously(
      (text) => setComment((c) => `${c} ${text}`.trim().slice(0, 1000)),
      () => {
        setNote('noVoice')
        end()
      },
    )
    const until = Date.now() + SECONDS * 1000
    setLeft(SECONDS)
    setSpoke(true)
    const id = window.setInterval(() => {
      const s = Math.ceil((until - Date.now()) / 1000)
      if (s <= 0) end()
      else setLeft(s)
    }, 250)
    end = () => {
      if (stopRef.current !== end) return
      stopRef.current = null
      window.clearInterval(id)
      stopListening?.()
      setLeft(null)
      if (meter) {
        const a = meter.stop()
        setAcoustic(a)
        if (!a) setNote((n) => n ?? 'noMeasure')
      }
    }
    stopRef.current = end
  }

  const save = () => {
    if (fatigue === null || exertion === null) return
    stopRef.current?.()
    const k: Entry = { id: newId(), at: new Date().toISOString(), fatigue, exertion, discomfortNote: discomfortNote.trim(), comment: comment.trim(), method: spoke ? 'voice' : 'manual', acoustic: consents.voiceTrends ? acoustic : null }
    if (!checkins.put(k)) return setNote('failed')
    setNote('saved')
    setFatigue(null)
    setExertion(null)
    setDiscomfort('')
    setComment('')
    setSpoke(false)
    setAcoustic(null)
  }
  const trends = (on: boolean) => {
    if (!on) {
      if (list.some((k) => k.acoustic) && !window.confirm(t('ck.withdrawAsk'))) return
      removeAcoustic()
      setAcoustic(null)
    }
    updateConsents({ voiceTrends: on })
  }

  return (
    <div className="page page--narrow">
      <h1 className="h1">{t('ck.title')}</h1>
      {note === 'saved' && <p className="note note--good" role="status">{t('ck.saved')}</p>}
      <section className="card card--light stack">
        <Scale label={t('ck.fatigue')} value={fatigue} onChange={setFatigue} />
        <Scale label={t('ck.exertion')} value={exertion} onChange={setExertion} />
        <label className="field">
          <span className="field__label">{t('ck.discomfort')} ({t('c.optional')})</span>
          <input className="input" maxLength={300} value={discomfortNote} onChange={(e) => setDiscomfort(e.target.value)} />
        </label>
        {canListen() && (
          <div className="stack stack--tight">
            {left === null ? (
              <Button variant="secondary" icon={<Mic size={20} aria-hidden="true" />} onClick={() => void speak()}>{t('ck.voice')}</Button>
            ) : (
              <Button icon={<Square size={18} aria-hidden="true" />} onClick={() => stopRef.current?.()}>{t('ck.stop')} · {t('ck.listening', { n: left })}</Button>
            )}
            <small className="note">{t('ck.voiceHint')} {t('ck.browserNote')}</small>
          </div>
        )}
        {(note === 'noVoice' || note === 'noMeasure') && <p className="note note--warn" role="alert">{t(`ck.${note}`)}</p>}
        <label className="field">
          <span className="field__label">{spoke ? t('ck.heard') : t('ck.comment')} ({t('c.optional')})</span>
          <textarea className="input" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
        </label>
        {acoustic && <AcousticLine a={acoustic} />}
        {red && (
          <div className="advice advice--urgent stack" role="alert">
            <p>{SAFETY_MESSAGES[language]}</p>
            <button type="button" className="em-btn em-btn--help" onClick={() => openHelp('manual_sos')}><Siren size={20} aria-hidden="true" /> SOS</button>
          </div>
        )}
        {note === 'failed' && <p className="note note--bad" role="alert">{t('c.failed')}</p>}
        <Button onClick={save} disabled={fatigue === null || exertion === null}>{t('c.save')}</Button>
        <p className="note">{t('ck.help')} <Link to="/assist" className="link">{t('as.report')}</Link></p>
      </section>

      <section className="card card--light">
        <Switch label={t('ck.trends')} hint={t('ck.trendsHint')} checked={consents.voiceTrends} onChange={trends} />
      </section>

      {list.length > 0 && (
        <section className="card card--light stack">
          <h2 className="h2">{t('ck.history')}</h2>
          <ul className="rows">
            {list.slice(0, 30).map((k) => (
              <li key={k.id}>
                <CheckInLine k={k} />
                <button type="button" className="icon-btn" aria-label={`${t('ck.delete')}: ${formatDateTime(k.at)}`} onClick={() => window.confirm(t('ck.deleteAsk')) && checkins.remove(k.id)}>
                  <Trash2 size={20} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function Scale({ label, value, onChange }: { label: string; value: number | null; onChange: (n: number) => void }) {
  const t = useT()
  return (
    <fieldset className="scale">
      <legend className="field__label">{label}</legend>
      <div className="scale__row">
        {Array.from({ length: 11 }, (_, n) => (
          <button key={n} type="button" aria-pressed={value === n} aria-label={`${label} ${n} / 10`} onClick={() => onChange(n)}>{n}</button>
        ))}
      </div>
      <div className="scale__ends"><span>{t('ck.low')}</span><span>{t('ck.high')}</span></div>
    </fieldset>
  )
}

function AcousticLine({ a }: { a: Acoustic }) {
  const t = useT()
  return (
    <small className="measured">
      <strong>{t('ck.measured')}:</strong> {t('ck.loud')} {a.loudnessDb} dB · {t('ck.pause')} {Math.round(a.pauseShare * 100)} %{a.pitchHz !== null && ` · ${t('ck.pitch')} ${a.pitchHz} Hz`}
    </small>
  )
}

/** What the person said and what was measured are always shown apart. */
export function CheckInLine({ k }: { k: Entry }) {
  const t = useT()
  return (
    <div className="rows__main">
      <strong>{formatDateTime(k.at)}</strong>
      <span>{t('ck.self')}: {t('ck.fatigue')} {k.fatigue}/10 · {t('ck.exertion')} {k.exertion}/10</span>
      {k.discomfortNote && <span>{k.discomfortNote}</span>}
      {k.comment && <span>“{k.comment}”</span>}
      {k.acoustic && <AcousticLine a={k.acoustic} />}
    </div>
  )
}
