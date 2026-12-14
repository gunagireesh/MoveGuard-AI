import { describe, expect, it, vi } from 'vitest'
import { MemoryStorage } from '../../test/memoryStorage'
import { SquatAnalyzer } from '../squat/analyzer'
import { addToHistory, clearHistory, deleteHistoryEntry, readHistory, sessionToCsv } from './history'

vi.stubGlobal('localStorage', new MemoryStorage())

function summary(durationMs: number) {
  // A real analyzer run with no frames: zero reps, measured duration only.
  return new SquatAnalyzer('side', 0).finish(durationMs)
}

describe('workout history', () => {
  it('stores completed sessions newest first and can delete them', () => {
    clearHistory()
    expect(addToHistory(summary(1000), 10)).toBeNull() // trivial session skipped
    const a = addToHistory(summary(30000), 10, new Date('2026-12-14T10:00:00Z'))!
    const b = addToHistory(summary(40000), 12, new Date('2026-12-14T11:00:00Z'))!
    expect(readHistory().map((e) => e.id)).toEqual([b.id, a.id])
    deleteHistoryEntry(a.id)
    expect(readHistory()).toHaveLength(1)
    clearHistory()
    expect(readHistory()).toHaveLength(0)
  })

  it('exports a CSV with the summary and limitations', () => {
    const csv = sessionToCsv({ savedAt: '2026-12-14T10:00:00Z', targetReps: 10, summary: summary(30000) })
    expect(csv).toContain('Repetitions counted,0')
    expect(csv).toContain('Target repetitions,10')
    expect(csv).toContain('Duration (s),30')
    expect(csv).toContain('not a diagnosis')
    expect(csv.split('\r\n').length).toBeGreaterThan(10)
  })
})
