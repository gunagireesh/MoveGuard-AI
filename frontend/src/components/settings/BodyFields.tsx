import { useState } from 'react'
import { cmToFtIn, ftInToCm, kgToLb, lbToKg, PERSON_LIMITS, updatePerson, usePerson, type Units } from '../../features/account/personStore'
import { useT } from '../../i18n'
import Choice from '../ui/Choice'

const within = (n: number, [lo, hi]: readonly [number, number]) => n >= lo && n <= hi

/** Height and weight in the chosen units. Stored in cm and kg. Nothing else in the app uses these numbers. */
export default function BodyFields() {
  const t = useT()
  const p = usePerson()
  // New inputs when the units change, so the text is converted.
  return (
    <div className="stack">
      <Choice label={t('pr.units')} value={p.units} onChange={(units: Units) => updatePerson({ units })} options={[{ value: 'metric', label: t('pr.metric') }, { value: 'imperial', label: t('pr.imperial') }]} />
      <Inputs key={p.units} />
    </div>
  )
}

function Inputs() {
  const t = useT()
  const p = usePerson()
  const metric = p.units === 'metric'
  const fi = p.heightCm === null ? null : cmToFtIn(p.heightCm)
  const [a, setA] = useState(p.heightCm === null ? '' : String(metric ? Math.round(p.heightCm) : fi!.ft))
  const [b, setB] = useState(fi && !metric ? String(fi.inch) : '')
  const [w, setW] = useState(p.weightKg === null ? '' : String(metric ? p.weightKg : kgToLb(p.weightKg)))
  const num = (s: string) => Number(s.replace(',', '.'))
  const height = (x: string, y: string) => (x.trim() === '' ? null : metric ? num(x) : ftInToCm(num(x), num(y || '0')))
  const weight = (x: string) => (x.trim() === '' ? null : metric ? num(x) : lbToKg(num(x)))
  const okH = (h: number | null) => h === null || within(h, PERSON_LIMITS.heightCm)
  const okW = (k: number | null) => k === null || within(k, PERSON_LIMITS.weightKg)
  const saveH = (x: string, y: string) => {
    const h = height(x, y)
    if (okH(h)) updatePerson({ heightCm: h })
  }
  const bad = !okH(height(a, b)) || !okW(weight(w))
  const field = (label: string, value: string, on: (v: string) => void) => (
    <label className="field">
      <span className="field__label">{label}</span>
      <input className="input" inputMode="decimal" maxLength={6} value={value} onChange={(e) => on(e.target.value)} />
    </label>
  )
  return (
    <>
      <div className="form-grid form-grid--tight">
        {field(`${t('pr.height')} (${metric ? 'cm' : t('pr.ft')})`, a, (v) => { setA(v); saveH(v, b) })}
        {!metric && field(`${t('pr.height')} (${t('pr.in')})`, b, (v) => { setB(v); saveH(a, v) })}
        {field(`${t('pr.weight')} (${metric ? 'kg' : 'lb'})`, w, (v) => { setW(v); const k = weight(v); if (okW(k)) updatePerson({ weightKg: k }) })}
      </div>
      {bad && <p className="note note--bad" role="alert">{t('pr.badNumber')}</p>}
    </>
  )
}
