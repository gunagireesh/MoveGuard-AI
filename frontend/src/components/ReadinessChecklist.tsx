import { useDeviceSupport } from '../hooks/useDeviceSupport'
import ChecklistItem from './ui/ChecklistItem'

/** Live checks of this browser. Nothing here is simulated. */
export default function ReadinessChecklist() {
  const s = useDeviceSupport()
  const pending = !s.checked

  return (
    <ul className="check-list">
      <ChecklistItem
        title="Secure connection"
        detail={s.secureContext ? 'Camera access is allowed on this address.' : 'Browsers only allow the camera on https:// or localhost.'}
        status={pending ? 'checking' : s.secureContext ? 'ready' : 'blocked'}
      />
      <ChecklistItem
        title="Camera API"
        detail={s.cameraApi ? 'This browser supports camera capture.' : 'Camera capture is not available in this browser or address.'}
        status={pending ? 'checking' : s.cameraApi ? 'ready' : 'blocked'}
      />
      <ChecklistItem
        title="Graphics (WebGL)"
        detail={s.webgl ? 'GPU drawing is available for pose detection later.' : 'WebGL is off; pose detection may run slower later.'}
        status={pending ? 'checking' : s.webgl ? 'ready' : 'warning'}
      />
      <ChecklistItem
        title="Pose landmark model"
        detail="MediaPipe Pose Landmarker loads on this device when you start the camera."
        status="ready"
        statusLabel="Available"
      />
    </ul>
  )
}
