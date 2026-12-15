import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import ContactForm from '../components/profile/ContactForm'
import BodyFields from '../components/settings/BodyFields'
import LanguagePicker from '../components/settings/LanguagePicker'
import Button from '../components/ui/Button'
import Choice from '../components/ui/Choice'
import Switch from '../components/ui/Switch'
import { EXERCISE_TYPES, EXPERIENCE, GOALS, PERSON_LIMITS, updatePerson, usePerson } from '../features/account/personStore'
import { syncNow } from '../features/account/sync'
import { useAuth } from '../features/auth/authContext'
import { updateConsents, updateProfile, useProfile } from '../features/profile/profileStore'
import { getSupabase } from '../lib/supabase'
import { useT } from '../i18n'

const ALL = [1, 2, 3, 4, 5, 6, 7] as const
const CAREGIVER = [1, 5, 7] as const

/** One question per screen. Every answer is saved at once, so closing the app loses nothing. */
export default function Onboarding() {
  const t = useT()
  const p = usePerson()
  const { contact, consents } = useProfile()
  const { status } = useAuth()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [at, setAt] = useState(0)
  const [name, setName] = useState(p.fullName)
  const [age, setAge] = useState(p.age === null ? '' : String(p.age))
  const [problem, setProblem] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const account = status === 'signed-in'
  const steps: readonly number[] = p.role === 'patient' ? ALL : CAREGIVER
  const step = steps[Math.min(at, steps.length - 1)]
  if (p.onboardedAt) return <Navigate to={from === '/onboarding' ? '/' : from} replace />

  const setRole = async (role: 'patient' | 'caregiver') => {
    const c = getSupabase()
    if (!c || role === p.role) return
    const { error } = await c.rpc('set_account_role', { new_role: role })
    setProblem(error ? t('ob.roleFixed') : null)
    if (!error) await syncNow()
  }
  const next = () => {
    setProblem(null)
    if (step === 1) {
      const n = age.trim() === '' ? null : Number(age)
      const badAge = n === null ? account : !Number.isInteger(n) || n < PERSON_LIMITS.age[0] || n > PERSON_LIMITS.age[1]
      if (account && name.trim().length < 2) return setProblem(t('auth.err.name'))
      if (badAge) return setProblem(t('auth.err.age'))
      updatePerson({ fullName: name.trim(), age: n })
      updateProfile((q) => ({ ...q, userName: q.userName || name.trim().split(/\s+/)[0] }))
    }
    if (step === 7) return updatePerson({ onboardedAt: new Date().toISOString() })
    setAt((i) => i + 1)
  }
  const toggle = (id: string) => updatePerson({ exerciseTypes: p.exerciseTypes.includes(id) ? p.exerciseTypes.filter((x) => x !== id) : [...p.exerciseTypes, id] })

  return (
    <main className="auth">
      <div className="auth__box">
        <div className="ob__top">
          {at > 0 && (
            <button type="button" className="icon-btn" onClick={() => setAt((i) => i - 1)} aria-label={t('c.back')}>
              <ArrowLeft size={22} />
            </button>
          )}
          <div className="ob__progress" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={at + 1} aria-label={t('ob.step', { n: at + 1, m: steps.length })}>
            <span style={{ width: `${((at + 1) / steps.length) * 100}%` }} />
          </div>
          <span className="note">{at + 1} / {steps.length}</span>
        </div>
        <h1 className="h1">{t(`ob.${step as 1}`)}</h1>

        {step === 1 && (
          <div className="stack">
            {at === 0 && <LanguagePicker />}
            <label className="field">
              <span className="field__label">{t('auth.fullName')}{!account && ` (${t('c.optional')})`}</span>
              <input className="input" value={name} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value.replace(/[<>{}]/g, ''))} />
            </label>
            <label className="field">
              <span className="field__label">{t('auth.age')}{!account && ` (${t('c.optional')})`}</span>
              <input className="input" value={age} inputMode="numeric" maxLength={3} onChange={(e) => setAge(e.target.value.replace(/\D/g, ''))} />
            </label>
            {account && (p.role === 'patient' || p.role === 'caregiver') && (
              <>
                <p className="field__label">{t('ob.role')}</p>
                <Choice big label={t('ob.role')} value={p.role} onChange={(r) => void setRole(r)} options={[{ value: 'patient', label: t('ob.rolePatient') }, { value: 'caregiver', label: t('ob.roleCare') }]} />
                <p className="note">{t('ob.rolePhysio')}</p>
              </>
            )}
          </div>
        )}
        {step === 2 && (
          <>
            <p className="note">{t('ob.2why')}</p>
            <BodyFields />
          </>
        )}
        {step === 3 && (
          <div className="stack">
            <Choice big label={t('pr.goal')} value={p.goal} onChange={(goal) => updatePerson({ goal })} options={GOALS.map((g) => ({ value: g, label: t(`goal.${g}`) }))} />
            <p className="field__label">{t('pr.experience')}</p>
            <Choice label={t('pr.experience')} value={p.experience} onChange={(experience) => updatePerson({ experience })} options={EXPERIENCE.map((g) => ({ value: g, label: t(`exp.${g}`) }))} />
          </div>
        )}
        {step === 4 && <Choice big label={t('ob.4')} value={p.exerciseTypes} onChange={toggle} options={EXERCISE_TYPES.map((x) => ({ value: x as string, label: t(`ex.${x}`) }))} />}
        {step === 5 && <LanguagePicker big />}
        {step === 6 && (
          <div className="stack">
            <p className="note">{t('ob.6why')}</p>
            {adding ? (
              <ContactForm existing={contact} onDone={() => setAdding(false)} />
            ) : contact ? (
              <p className="lead">{contact.name}</p>
            ) : (
              <Button variant="secondary" onClick={() => setAdding(true)}>{t('sf.contactAdd')}</Button>
            )}
            {contact && !adding && (
              <>
                <Switch label={t('ob.contactSms')} checked={consents.contactInEmergency} onChange={(on) => updateConsents({ contactInEmergency: on })} />
                <Switch label={t('sf.allowLocation')} checked={consents.shareLocation} onChange={(on) => updateConsents({ shareLocation: on })} />
              </>
            )}
            <p className="note">{t('ob.perms')}</p>
          </div>
        )}
        {step === 7 && (
          <div className="stack">
            <p className="lead">{t('ob.7text')}</p>
            {status === 'disabled' && <p className="note">{t('auth.off')}</p>}
            <p className="note">{t('c.disclaimer')}</p>
          </div>
        )}

        {problem && <p className="note note--bad" role="alert">{problem}</p>}
        {!adding && <Button onClick={next}>{t(step === 7 ? 'ob.finish' : 'c.next')}</Button>}
      </div>
    </main>
  )
}
