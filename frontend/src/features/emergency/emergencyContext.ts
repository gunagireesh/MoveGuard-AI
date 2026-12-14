import { createContext, useContext } from 'react'
import type { EmergencyReason } from './emergencyMessage'

/** Lets the emergency screen pause, resume or stop the running workout. */
export interface WorkoutControl {
  pause: () => void
  resume: () => void
  stop: () => void
}

export interface EmergencyApi {
  /** Shows the "Are you okay?" check-in with a countdown. */
  startCheckIn: (detail: string, opts?: { practice?: boolean }) => void
  /** Opens the emergency help screen directly (SOS). */
  openHelp: (reason: EmergencyReason, opts?: { practice?: boolean }) => void
  registerWorkout: (ctrl: WorkoutControl | null) => void
  /** True while the check-in or help screen is open. */
  active: boolean
}

const noop = () => {}
export const EmergencyCtx = createContext<EmergencyApi>({ startCheckIn: noop, openHelp: noop, registerWorkout: noop, active: false })

export function useEmergency(): EmergencyApi {
  return useContext(EmergencyCtx)
}
