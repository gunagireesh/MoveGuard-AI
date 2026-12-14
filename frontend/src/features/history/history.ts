import type { SessionSummary } from '../squat/analyzer'

/**
 * Completed-session history, stored only in this browser (localStorage) on this device.
 * Only measurements are stored, never video or images. The user can delete it on the Results page.
 */
const KEY = 'moveguard.history.v1'
export const HISTORY_MAX = 30

export interface HistoryEntry {
  id: string
  savedAt: string
  targetReps: number | null
  summary: SessionSummary
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function readHistory(): HistoryEntry[] {
  try {
    const raw = storage()?.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as HistoryEntry[]) : []
    return Array.isArray(list) ? list.filter((e) => e?.summary?.repRecords) : []
  } catch {
    return []
  }
}

export function addToHistory(summary: SessionSummary, targetReps: number | null, now = new Date()): HistoryEntry | null {
  // Sessions with nothing measured (started and finished immediately) are not worth keeping.
  if (summary.reps === 0 && summary.durationMs < 5000) return null
  const entry: HistoryEntry = { id: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`, savedAt: now.toISOString(), targetReps, summary }
  let list = [entry, ...readHistory()].slice(0, HISTORY_MAX)
  const s = storage()
  if (!s) return entry
  // If storage is full, drop the oldest sessions until it fits.
  while (list.length > 0) {
    try {
      s.setItem(KEY, JSON.stringify(list))
      return entry
    } catch {
      list = list.slice(0, -1)
    }
  }
  return null
}

export function deleteHistoryEntry(id: string) {
  const list = readHistory().filter((e) => e.id !== id)
  try {
    storage()?.setItem(KEY, JSON.stringify(list))
  } catch {
    // ignore
  }
}

export function clearHistory() {
  try {
    storage()?.removeItem(KEY)
  } catch {
    // ignore
  }
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const n1 = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(1))

/** CSV report: session summary block, then one row per counted rep. Measured values only. */
export function sessionToCsv(e: { savedAt: string; targetReps: number | null; summary: SessionSummary }): string {
  const s = e.summary
  const rows: unknown[][] = [
    ['MoveGuard AI workout report (movement observations, not a diagnosis)'],
    ['Finished', e.savedAt],
    ['Exercise', 'Bodyweight squat'],
    ['Camera view', s.view],
    ['Duration (s)', Math.round(s.durationMs / 1000)],
    ['Repetitions counted', s.reps],
    ['Target repetitions', e.targetReps ?? ''],
    ['Too shallow to count', s.shallowAttempts],
    ['Not counted (tracking lost / too fast or slow)', s.cancelledReps],
    ['Body tracked (% of session)', Math.round(s.trackedShare * 100)],
    [`Average smallest knee angle, left (deg, ${s.kneeAngleKind})`, n1(s.avgKneeAngle.left)],
    [`Average smallest knee angle, right (deg, ${s.kneeAngleKind})`, n1(s.avgKneeAngle.right)],
    ['Average smallest hip angle (deg, side view)', n1(s.avgHipAngle)],
    ['Average max trunk lean (deg, side view)', n1(s.avgMaxTrunkLean)],
    [],
    ['Observation', 'Reps seen in'],
    ...s.deviations.map((d) => [d.text, d.reps]),
    [],
    ['Rep', 'Duration (s)', 'Peak hip descent (%)', 'Usable frames (%)', 'Min knee L (deg)', 'Min knee R (deg)', 'Min knee side (deg)', 'Min hip (deg)', 'Max trunk lean (deg)', 'Depth', 'Observations'],
    ...s.repRecords.map((r) => [
      r.index,
      (r.durationMs / 1000).toFixed(2),
      Math.round(r.peakDepth * 100),
      r.frames > 0 ? Math.round((r.usableFrames / r.frames) * 100) : '',
      n1(r.front?.minKneeAngle.left),
      n1(r.front?.minKneeAngle.right),
      n1(r.side?.minKneeAngle),
      n1(r.side?.minHipAngle),
      n1(r.side?.maxTrunkLean),
      r.side?.depthCategory ?? '',
      r.observations.map((o) => o.text).join('; '),
    ]),
    [],
    ['Limitations'],
    ...s.limitations.map((l) => [l]),
  ]
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob(['\ufeff' + text], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
