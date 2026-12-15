import LanguagePicker from '../../components/settings/LanguagePicker'
import VoiceSettings from '../../components/settings/VoiceSettings'
import BackLink from '../../components/ui/BackLink'
import Switch from '../../components/ui/Switch'
import { updateSettings, useProfile } from '../../features/profile/profileStore'
import { useT } from '../../i18n'

export default function SettingsPage() {
  const t = useT()
  const { settings: s } = useProfile()
  return (
    <div className="page page--narrow">
      <BackLink to="/profile" />
      <h1 className="h1">{t('pr.settings')}</h1>
      <section className="card card--light stack"><h2 className="h2">{t('pr.language')}</h2><LanguagePicker /></section>
      <section className="card card--light stack"><h2 className="h2">{t('v.title')}</h2><VoiceSettings /></section>
      <section className="card card--light stack">
        <h2 className="h2">{t('access.title')}</h2>
        <Switch label={t('access.large')} checked={s.largeText} onChange={(on) => updateSettings({ largeText: on })} />
        <Switch label={t('access.contrast')} checked={s.highContrast} onChange={(on) => updateSettings({ highContrast: on })} />
      </section>
    </div>
  )
}
