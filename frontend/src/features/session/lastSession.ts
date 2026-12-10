import type { SessionSummary } from '../squat/analyzer'

/**
 * Keeps the most recent session summary in sessionStorage so the Results page can show it.
 * It lives only in this browser tab: closing the tab removes it, and nothing leaves the device.
 * Saving a session history is a later phase.
 */
const KEY = 'moveguard.lastSession.v1'

export interface StoredSession {
  savedAt: string
  summary: SessionSummary
}

export function saveLastSession(summary: SessionSummary): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ savedAt: new Date().toISOString(), summary } satisfies StoredSession))
  } catch {
    // Storage full or blocked: the summary is still shown on the camera page.
  }
}

export function loadLastSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredSession
    return parsed?.summary?.repRecords ? parsed : null
  } catch {
    return null
  }
}

export function clearLastSession(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
