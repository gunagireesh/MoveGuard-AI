import { Camera, CameraOff, RotateCcw } from 'lucide-react'
import Button from '../ui/Button'
import type { CameraDevice, CameraStatus } from '../../hooks/useCamera'
import type { CameraView } from '../../features/pose/landmarks'

interface CameraControlsProps {
  status: CameraStatus
  devices: CameraDevice[]
  activeDeviceId?: string
  view: CameraView
  /** True while a squat session runs: the view cannot change mid-session. */
  viewLocked?: boolean
  mirrored: boolean
  onStart: () => void
  onStop: () => void
  onRetry: () => void
  onSelectDevice: (deviceId: string) => void
  onViewChange: (view: CameraView) => void
  onMirrorChange: (mirrored: boolean) => void
}

export default function CameraControls(p: CameraControlsProps) {
  const running = p.status === 'live' || p.status === 'requesting'

  return (
    <div className="camera-controls">
      <div className="camera-controls__buttons">
        {running ? (
          <Button variant="secondary" onClick={p.onStop} icon={<CameraOff size={18} aria-hidden="true" />}>
            Stop camera
          </Button>
        ) : (
          <Button onClick={p.onStart} icon={<Camera size={18} aria-hidden="true" />}>
            Start camera
          </Button>
        )}
        <Button variant="ghost" onClick={p.onRetry} icon={<RotateCcw size={18} aria-hidden="true" />}>
          Retry
        </Button>
      </div>

      <div className="camera-controls__options">
        <div className="field">
          <span className="field__label" id="view-label">
            Camera view
          </span>
          <div className="segmented" role="radiogroup" aria-labelledby="view-label">
            {(['front', 'side'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={p.view === v}
                disabled={p.viewLocked}
                className={`segmented__option ${p.view === v ? 'is-active' : ''}`}
                onClick={() => p.onViewChange(v)}
              >
                {v === 'front' ? 'Front view' : 'Side view'}
              </button>
            ))}
          </div>
          {p.viewLocked && <span className="metric__note">Finish the session to change the view.</span>}
        </div>

        <label className="field">
          <span className="field__label">Camera</span>
          <select
            className="select"
            value={p.activeDeviceId ?? ''}
            disabled={p.devices.length < 2 || p.status === 'requesting'}
            onChange={(e) => p.onSelectDevice(e.target.value)}
          >
            {p.devices.length === 0 && <option value="">Available after the camera starts</option>}
            {p.devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label}
              </option>
            ))}
          </select>
        </label>

        <label className="toggle">
          <input type="checkbox" checked={p.mirrored} onChange={(e) => p.onMirrorChange(e.target.checked)} />
          <span className="toggle__track" aria-hidden="true" />
          <span className="field__label">Mirror preview</span>
        </label>
      </div>
    </div>
  )
}
