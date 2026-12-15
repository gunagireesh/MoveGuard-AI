import { scopedKey } from '../../lib/localStore'

/**
 * A record, on this device only, of what happened in each emergency screen: what triggered it,
 * what the user chose and what MoveGuard actually did. Kept so the user can check later.
 */
const BASE = 'moveguard.emergencyLog.v1'
const MAX = 30

export interface EmergencyLogEntry {
  at: string
  trigger: 'manual_sos' | 'possible_distress' | 'discomfort_report' | 'practice'
  outcome: string
  actions: string[]
}

export function readEmergencyLog(): EmergencyLogEntry[] {
  try {
    const raw = localStorage.getItem(scopedKey(BASE))
    const list = raw ? (JSON.parse(raw) as EmergencyLogEntry[]) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function appendEmergencyLog(e: EmergencyLogEntry) {
  try {
    localStorage.setItem(scopedKey(BASE), JSON.stringify([e, ...readEmergencyLog()].slice(0, MAX)))
  } catch {
    // ignore
  }
}

export function clearEmergencyLog() {
  try {
    localStorage.removeItem(scopedKey(BASE))
  } catch {
    // ignore
  }
}
