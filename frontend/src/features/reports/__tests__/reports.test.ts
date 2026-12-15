import { describe, expect, it } from 'vitest'
import { manualWorkout } from '../../workouts/store'
import { cell, workoutCsv, workoutsCsv } from '../csv'
import { buildReport, latin } from '../pdf'

const w = (note = '') => manualWorkout({ exercise: 'push-up', startedAt: new Date('2026-12-14T10:00:00Z'), durationMs: 90000, reps: 12, sets: 1, distanceM: null, note })

describe('CSV', () => {
  it('cannot be turned into a spreadsheet formula, and quotes correctly', () => {
    expect(cell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`)
    for (const bad of ['+1', '-1', '@x', '\tx']) expect(cell(bad).replace(/^"/, '').startsWith("'")).toBe(true)
    expect(cell(-5)).toBe('-5')
    expect(cell('a,b')).toBe('"a,b"')
    expect(cell(null)).toBe('')
    expect(cell(NaN)).toBe('')
  })
  it('says what was typed and what is missing', () => {
    const csv = workoutsCsv([w('=1+1')])
    expect(csv).toContain('typed by the user')
    expect(csv).toContain('insufficient data')
    expect(csv).toContain("'=1+1")
    expect(csv).toContain('not a diagnosis')
    expect(workoutCsv(w())).toContain('Reps,12')
  })
})

describe('PDF', () => {
  it('makes a real PDF with the disclaimer, over several pages', async () => {
    const doc = await buildReport(Array.from({ length: 40 }, () => w('note')), { name: 'Asha', age: 30 }, 'All workouts')
    const raw = doc.output()
    expect(raw.startsWith('%PDF-')).toBe(true)
    expect(doc.getNumberOfPages()).toBeGreaterThan(1)
    expect(raw).toContain('Not a medical report')
    expect(raw).toContain('Not measured')
  })
  it('says so when a script cannot be printed instead of printing rubbish', () => {
    expect(latin('நன்று')).toContain('another script')
    expect(latin('Café – “ok”')).toBe('Café - "ok"')
  })
})
