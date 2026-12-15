import { useState } from 'react'
import { MessageCircle, X } from 'lucide-react'
import AssistantChat from './AssistantChat'
import { useT } from '../../i18n'
import type { WorkoutContext } from '../../features/assistant/context'

/** Floating assistant on the workout page. Opening it never stops the camera or the session. */
export default function AssistantDrawer({ getContext, onEmergency }: { getContext: () => WorkoutContext; onEmergency?: () => void }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <button type="button" className="assistant-fab" onClick={() => setOpen(true)} aria-label={t('coach.title')}>
        <MessageCircle size={20} aria-hidden="true" />
        <span>{t('coach.title')}</span>
      </button>
    )
  }
  return (
    <aside className="assistant-drawer" aria-label={t('coach.title')}>
      <header className="assistant-drawer__head">
        <p className="assistant-drawer__title">{t('coach.title')}</p>
        <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label={t('c.close')}>
          <X size={18} />
        </button>
      </header>
      <AssistantChat getContext={getContext} onEmergency={onEmergency} compact />
    </aside>
  )
}
