import { Siren } from 'lucide-react'
import { useEmergency } from '../../features/emergency/emergencyContext'

/** Always-visible SOS control on the workout page. */
export default function SOSButton() {
  const { openHelp, active } = useEmergency()
  if (active) return null
  return (
    <button type="button" className="sos-btn" onClick={() => openHelp('manual_sos')} aria-label="SOS: stop the workout and open emergency options">
      <Siren size={20} aria-hidden="true" />
      <span>SOS</span>
    </button>
  )
}
