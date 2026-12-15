import { useEffect, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { LANGUAGE_NAMES, usePerson } from '../../features/account/personStore'
import { updateSettings, useProfile } from '../../features/profile/profileStore'
import { canListen, canSpeak, hasVoice, say } from '../../features/voice/speech'
import { useT } from '../../i18n'
import Button from '../ui/Button'
import Switch from '../ui/Switch'

/** Voice guidance, voice speed, voice commands and the help gesture. Everything is off until the user turns it on. */
export default function VoiceSettings() {
  const t = useT()
  const { language } = usePerson()
  const { settings: s } = useProfile()
  const [, voicesChanged] = useState(0)
  useEffect(() => {
    if (!canSpeak()) return
    const l = () => voicesChanged((n) => n + 1)
    window.speechSynthesis.addEventListener?.('voiceschanged', l)
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', l)
  }, [])
  return (
    <div className="stack">
      <Switch label={t('v.guide')} checked={s.voiceCoaching} disabled={!canSpeak()} onChange={(on) => updateSettings({ voiceCoaching: on })} />
      <Switch label={t('v.corrections')} checked={s.voiceCoaching && s.voiceCorrections} disabled={!s.voiceCoaching} onChange={(on) => updateSettings({ voiceCorrections: on })} />
      {!hasVoice(language) && <p className="note note--warn">{t('v.noVoice', { language: LANGUAGE_NAMES[language] })}</p>}
      <div className="row">
        <label className="field field--grow">
          <span className="field__label">{t('v.speed')}</span>
          <input type="range" min={0.6} max={1.4} step={0.1} value={s.voiceRate} onChange={(e) => updateSettings({ voiceRate: Number(e.target.value) })} />
        </label>
        <Button variant="secondary" icon={<Volume2 size={18} aria-hidden="true" />} disabled={!canSpeak()} onClick={() => say('w.good', undefined, { interrupt: true })}>
          {t('v.test')}
        </Button>
      </div>
      <Switch label={t('v.commands')} hint={canListen() ? t('v.commandsHint') : t('v.noCommands')} checked={s.voiceCommands && canListen()} disabled={!canListen()} onChange={(on) => updateSettings({ voiceCommands: on })} />
      <Switch label={t('as.gesture')} hint={t('as.gestureHint')} checked={s.gestureHelp} onChange={(on) => updateSettings({ gestureHelp: on })} />
    </div>
  )
}
