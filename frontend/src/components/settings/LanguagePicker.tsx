import { LANGUAGES, LANGUAGE_NAMES, updatePerson, usePerson } from '../../features/account/personStore'
import { useT } from '../../i18n'
import Choice from '../ui/Choice'

/** Every language is written in its own script, so it can be found without knowing the current one. */
export default function LanguagePicker({ big }: { big?: boolean }) {
  const t = useT()
  const { language } = usePerson()
  return <Choice big={big} label={t('pr.language')} value={language} onChange={(l) => updatePerson({ language: l })} options={LANGUAGES.map((l) => ({ value: l, label: LANGUAGE_NAMES[l] }))} />
}
