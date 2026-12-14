import { LIMITS, updateSettings, useProfile, type TargetDepth } from '../../features/profile/profileStore'
import type { CameraView } from '../../features/pose/landmarks'

/** Target reps, depth target, voice coaching and the experimental check-in prompt. */
export default function WorkoutSettingsPanel({ view, locked }: { view: CameraView; locked: boolean }) {
  const { settings } = useProfile()
  return (
    <div className="form-grid">
      <label className="field">
        <span className="field__label">Target repetitions</span>
        <input
          className="input"
          type="number"
          inputMode="numeric"
          min={LIMITS.targetReps[0]}
          max={LIMITS.targetReps[1]}
          value={settings.targetReps}
          onChange={(e) => updateSettings({ targetReps: Number(e.target.value) })}
        />
      </label>
      <label className="field">
        <span className="field__label">Depth target (Side view only)</span>
        <select className="input" value={settings.targetDepth} onChange={(e) => updateSettings({ targetDepth: e.target.value as TargetDepth })} disabled={locked && view !== 'side'}>
          <option value="any">No target</option>
          <option value="near-parallel">Near parallel</option>
          <option value="parallel-or-below">Hips at or below knees</option>
        </select>
      </label>
      <label className="toggle">
        <input type="checkbox" checked={settings.voiceCoaching} onChange={(e) => updateSettings({ voiceCoaching: e.target.checked })} />
        Voice coaching (speaks your rep count)
      </label>
      <label className="toggle">
        <input type="checkbox" checked={settings.distressDetection} onChange={(e) => updateSettings({ distressDetection: e.target.checked })} />
        Safety check-in if I may have fallen (experimental)
      </label>
      <p className="metric__note form-grid__full">
        The check-in is an experimental, unvalidated rule: it asks &quot;Are you okay?&quot; when your body changes quickly from upright to lying and stays still. It can miss
        real falls (for example falling toward the camera) and can trigger during floor exercises. It never calls anyone by itself. Losing camera tracking is never treated as a
        fall. Use the SOS button if you need help.
      </p>
    </div>
  )
}
