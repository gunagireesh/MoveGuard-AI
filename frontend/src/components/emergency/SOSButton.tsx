import { Siren } from 'lucide-react'
import { useEmergency } from '../../features/emergency/emergencyContext'
import { useT } from '../../i18n'

/** Always-visible SOS control on the workout page. */
export default function SOSButton() {
  const t = useT()
  const { openHelp, active } = useEmergency()
  if (active) return null
  return (
    <button type="button" className="sos-btn" onClick={() => openHelp('manual_sos')} aria-label={t('em.sosLabel')}>
      <Siren size={20} aria-hidden="true" />
      <span>SOS</span>
    </button>
  )
}
