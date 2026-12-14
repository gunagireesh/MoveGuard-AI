import { useState, type FormEvent } from 'react'
import { COUNTRY_CODES, normalizePhone, phoneError } from '../../features/profile/phone'
import { saveContact, type EmergencyContact } from '../../features/profile/profileStore'

const RELATIONSHIPS = ['Parent', 'Spouse or partner', 'Sibling', 'Child', 'Relative', 'Friend', 'Neighbour', 'Caregiver', 'Other'] as const

/** Add or edit the emergency contact. Only the fields needed to reach them are collected. */
export default function ContactForm({ existing, onDone }: { existing: EmergencyContact | null; onDone: () => void }) {
  const [name, setName] = useState(existing?.name ?? '')
  const [relationship, setRelationship] = useState(existing?.relationship ?? '')
  const [countryCode, setCountryCode] = useState(existing?.countryCode ?? '+91')
  const [number, setNumber] = useState(existing?.number ?? '')
  const [touched, setTouched] = useState(false)

  const nameErr = name.trim().length < 2 ? 'Enter the contact’s name.' : /[<>{}]/.test(name) ? 'Use letters, spaces and simple punctuation only.' : null
  const relErr = relationship ? null : 'Choose the relationship.'
  const phoneErr = phoneError(countryCode, number)
  const valid = !nameErr && !relErr && !phoneErr

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    const phone = normalizePhone(countryCode, number)
    if (!valid || !phone) return
    saveContact({ name: name.trim().slice(0, 60), relationship, countryCode, number: number.trim(), phone })
    onDone()
  }

  return (
    <form className="form-grid" onSubmit={submit} noValidate>
      <label className="field">
        <span className="field__label">Contact’s full name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" aria-invalid={touched && !!nameErr} />
        {touched && nameErr && <span className="field__error">{nameErr}</span>}
      </label>
      <label className="field">
        <span className="field__label">Relationship to you</span>
        <select className="input" value={relationship} onChange={(e) => setRelationship(e.target.value)} aria-invalid={touched && !!relErr}>
          <option value="">Choose…</option>
          {RELATIONSHIPS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        {touched && relErr && <span className="field__error">{relErr}</span>}
      </label>
      <label className="field">
        <span className="field__label">Country code</span>
        <select className="input" value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
          {COUNTRY_CODES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field__label">Mobile number</span>
        <input
          className="input"
          type="tel"
          inputMode="tel"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          placeholder={countryCode === '+91' ? '98765 43210' : 'Number without country code'}
          maxLength={16}
          autoComplete="off"
          aria-invalid={touched && !!phoneErr}
        />
        {touched && phoneErr && <span className="field__error">{phoneErr}</span>}
      </label>
      <div className="form-grid__full em-row">
        <button type="submit" className="btn btn--primary">
          <span>{existing ? 'Save changes' : 'Save contact'}</span>
        </button>
        <button type="button" className="btn btn--ghost" onClick={onDone}>
          <span>Cancel</span>
        </button>
      </div>
      {existing && existing.verification.status === 'verified' && (
        <p className="metric__note form-grid__full">Changing the number removes its verified status; you would need to verify the new number.</p>
      )}
    </form>
  )
}
