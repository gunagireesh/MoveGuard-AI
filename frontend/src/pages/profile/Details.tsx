import { useState } from 'react'
import BackLink from '../../components/ui/BackLink'
import BodyFields from '../../components/settings/BodyFields'
import Choice from '../../components/ui/Choice'
import { EXERCISE_TYPES, EXPERIENCE, GOALS, PERSON_LIMITS, updatePerson, usePerson } from '../../features/account/personStore'
import { useT } from '../../i18n'

export default function Details() {
  const t = useT()
  const p = usePerson()
  const [age, setAge] = useState(p.age === null ? '' : String(p.age))
  const n = Number(age)
  const badAge = age !== '' && (n < PERSON_LIMITS.age[0] || n > PERSON_LIMITS.age[1])
  const toggle = (id: string) => updatePerson({ exerciseTypes: p.exerciseTypes.includes(id) ? p.exerciseTypes.filter((x) => x !== id) : [...p.exerciseTypes, id] })
  return (
    <div className="page page--narrow">
      <BackLink to="/profile" />
      <h1 className="h1">{t('pr.personal')}</h1>
      <section className="card card--light stack">
        <label className="field">
          <span className="field__label">{t('auth.fullName')}</span>
          <input className="input" value={p.fullName} maxLength={80} autoComplete="name" onChange={(e) => updatePerson({ fullName: e.target.value.replace(/[<>{}]/g, '') })} />
        </label>
        <label className="field">
          <span className="field__label">{t('auth.age')}</span>
          <input
            className="input" inputMode="numeric" maxLength={3} value={age}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '')
              setAge(v)
              const k = Number(v)
              if (k >= PERSON_LIMITS.age[0] && k <= PERSON_LIMITS.age[1]) updatePerson({ age: k })
            }}
          />
          {badAge && <span className="field__error">{t('auth.err.age')}</span>}
        </label>
        <BodyFields />
        <p className="note">{t('ob.2why')}</p>
      </section>
      <section className="card card--light stack">
        <p className="field__label">{t('pr.goal')}</p>
        <Choice label={t('pr.goal')} value={p.goal} onChange={(goal) => updatePerson({ goal })} options={GOALS.map((g) => ({ value: g, label: t(`goal.${g}`) }))} />
        <p className="field__label">{t('pr.experience')}</p>
        <Choice label={t('pr.experience')} value={p.experience} onChange={(experience) => updatePerson({ experience })} options={EXPERIENCE.map((g) => ({ value: g, label: t(`exp.${g}`) }))} />
        <p className="field__label">{t('ob.4')}</p>
        <Choice label={t('ob.4')} value={p.exerciseTypes} onChange={toggle} options={EXERCISE_TYPES.map((x) => ({ value: x as string, label: t(`ex.${x}`) }))} />
      </section>
    </div>
  )
}
