import { useState, type FormEvent } from 'react'
import { COUNTRY_CODES, normalizePhone, phoneError } from '../../features/profile/phone'
import { saveContact, type EmergencyContact } from '../../features/profile/profileStore'
import { useT } from '../../i18n'
import Button from '../ui/Button'

/** Stored and sent in English, shown in the user's language. */
const RELATIONSHIPS = ['Parent', 'Spouse or partner', 'Sibling', 'Child', 'Relative', 'Friend', 'Neighbour', 'Caregiver', 'Other'] as const

/** Add or edit the emergency contact. Only the fields needed to reach them are collected. */
export default function ContactForm({ existing, onDone }: { existing: EmergencyContact | null; onDone: () => void }) {
  const t = useT()
  const [name, setName] = useState(existing?.name ?? '')
  const [relationship, setRelationship] = useState(existing?.relationship ?? '')
  const [countryCode, setCountryCode] = useState(existing?.countryCode ?? '+91')
  const [number, setNumber] = useState(existing?.number ?? '')
  const [touched, setTouched] = useState(false)

  const nameErr = name.trim().length < 2 || /[<>{}]/.test(name)
  const phoneErr = phoneError(countryCode, number) !== null

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    const phone = normalizePhone(countryCode, number)
    if (nameErr || !relationship || phoneErr || !phone) return
    saveContact({ name: name.trim().slice(0, 60), relationship, countryCode, number: number.trim(), phone })
    onDone()
  }

  return (
    <form className="form-grid" onSubmit={submit} noValidate>
      <label className="field">
        <span className="field__label">{t('cf.name')}</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" aria-invalid={touched && nameErr} />
        {touched && nameErr && <span className="field__error">{t('auth.err.name')}</span>}
      </label>
      <label className="field">
        <span className="field__label">{t('cf.relation')}</span>
        <select className="input" value={relationship} onChange={(e) => setRelationship(e.target.value)} aria-invalid={touched && !relationship}>
          <option value="">{t('c.choose')}</option>
          {RELATIONSHIPS.map((r) => <option key={r} value={r}>{t(`cf.r.${r}`)}</option>)}
        </select>
        {touched && !relationship && <span className="field__error">{t('cf.badRelation')}</span>}
      </label>
      <label className="field">
        <span className="field__label">{t('cf.country')}</span>
        <select className="input" value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
          {COUNTRY_CODES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
        </select>
      </label>
      <label className="field">
        <span className="field__label">{t('cf.mobile')}</span>
        <input className="input" type="tel" inputMode="tel" value={number} onChange={(e) => setNumber(e.target.value)} maxLength={16} autoComplete="off" aria-invalid={touched && phoneErr} />
        {touched && phoneErr && <span className="field__error">{t('cf.badPhone')}</span>}
      </label>
      <div className="form-grid__full row">
        <Button type="submit">{t('c.save')}</Button>
        <Button variant="secondary" onClick={onDone}>{t('c.cancel')}</Button>
      </div>
    </form>
  )
}
