import { useState } from 'react'
import { MessageCircle, X } from 'lucide-react'
import AssistantChat from './AssistantChat'
import type { WorkoutContext } from '../../features/assistant/context'

/** Floating assistant on the Camera page. Opening it never stops the camera or the session. */
export default function AssistantDrawer({ getContext, onEmergency }: { getContext: () => WorkoutContext; onEmergency?: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      {!open && (
        <button type="button" className="assistant-fab" onClick={() => setOpen(true)} aria-label="Open exercise assistant">
          <MessageCircle size={20} aria-hidden="true" />
          <span>Ask coach</span>
        </button>
      )}
      {open && (
        <aside className="assistant-drawer" aria-label="Exercise assistant">
          <header className="assistant-drawer__head">
            <p className="assistant-drawer__title">Exercise assistant</p>
            <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Close assistant">
              <X size={18} />
            </button>
          </header>
          <AssistantChat getContext={getContext} onEmergency={onEmergency} compact />
        </aside>
      )}
    </>
  )
}
