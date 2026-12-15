import { useSyncExternalStore } from 'react'
import { Square } from 'lucide-react'
import { useProfile } from '../../features/profile/profileStore'
import { coach } from '../../features/voice/coach'
import { useT } from '../../i18n'
import Switch from '../ui/Switch'

/** Voice coach controls and the last line spoken, shown during a camera workout. */
export default function CoachBar() {
  const t = useT()
  const { settings } = useProfile()
  const line = useSyncExternalStore(coach.subscribeLine, coach.getLine)
  const muted = useSyncExternalStore(coach.subscribeLine, coach.isMuted)
  const status = !settings.voiceCoaching ? 'coach.status.off' : muted ? 'coach.status.muted' : 'coach.status.on'
  return (
    <section className="coach-bar" aria-label={t('coach.voice')}>
      <Switch label={t('coach.voice')} checked={settings.voiceCoaching} onChange={(on) => (on ? coach.enableVoice() : coach.disableVoice())} />
      <p className="coach-bar__status" role="status">{t(status)}</p>
      {line && <p className="coach-bar__line" aria-live="polite">{line}</p>}
      <div className="coach-bar__controls">
        <button type="button" className="btn btn--ghost" onClick={() => coach.setMuted(!muted)} disabled={!settings.voiceCoaching}>
          {muted ? t('coach.unmute') : t('coach.mute')}
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => coach.stop()}>
          <Square size={18} aria-hidden="true" />
          <span>{t('coach.stop')}</span>
        </button>
      </div>
    </section>
  )
}
