import type { jsPDF } from 'jspdf'
import type { WorkoutRecord } from '../workouts/types'
import { totals } from '../workouts/stats'
import { en, enCode, enName } from './csv'

/**
 * PDF report in English, made on this device. The built-in PDF fonts have no Tamil, Hindi or Telugu letters,
 * so text in those scripts is replaced by a note. The Print button makes a report in the user's own language.
 */
export const latin = (s: string) => (/[^\n\x20-\x7e\xa0-\xff]/.test(s.replace(/[‘’“”–—]/g, '')) ? '(written in another script, see the app)' : s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-'))
const date = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const time = (ms: number) => `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`

export async function buildReport(list: WorkoutRecord[], who: { name: string; age: number | null }, period: string): Promise<jsPDF> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  let y = 20
  const write = (text: string, size = 10, bold = false, gap = 1.5, x = 16) => {
    doc.setFontSize(size)
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    for (const line of doc.splitTextToSize(latin(text), 194 - x) as string[]) {
      if (y > 280) {
        doc.addPage()
        y = 18
      }
      doc.text(line, x, y)
      y += size * 0.45
    }
    y += gap
  }
  write('MoveGuard AI workout report', 18, true, 3)
  if (who.name) write(`Name: ${latin(who.name)}`)
  if (who.age !== null) write(`Age: ${who.age}`)
  write(`Period: ${period}`)
  write(`Made on ${date(new Date().toISOString())}`)
  write('Movement observations from a phone or laptop camera. Not a medical report and not a diagnosis. Not reviewed by a clinician.', 10, true, 4)
  const s = totals(list)
  write(`Total: ${s.workouts} workouts, ${s.minutes} active minutes, ${s.reps} reps`, 12, true, 4)
  for (const w of list) {
    if (y > 255) {
      doc.addPage()
      y = 18
    }
    write(`${enName(w.exercise)}  |  ${date(w.startedAt)}`, 12, true)
    const parts = [time(w.durationMs)]
    if (w.reps) parts.push(`${w.reps}${w.targetReps ? ` of ${w.targetReps}` : ''} reps${w.sets > 1 ? ` x ${w.sets} sets` : ''}`)
    if (w.sideReps) parts.push(`left ${w.sideReps.left}, right ${w.sideReps.right}`)
    if (w.holdMs !== null) parts.push(`held ${Math.round(w.holdMs / 1000)} s`)
    if (w.distanceM) parts.push(`${(w.distanceM / 1000).toFixed(2)} km (typed by the user)`)
    write(parts.join('  |  '))
    if (w.tracking === 'manual') write('Typed in by the user. Not measured.')
    else {
      write(`Movement consistency: ${w.consistency.score === null ? `insufficient data${w.consistency.reason ? ` (${enCode('con', w.consistency.reason)})` : ''}` : `${w.consistency.score} / 100`}   |   Body tracked: ${Math.round((w.trackedShare ?? 0) * 100)} %`)
      if (w.metrics.length) write(w.metrics.map((m) => `${enCode('metric', m.code)}: ${m.value}${m.unit === 'deg' ? '°' : m.unit ? ` ${m.unit}` : ''}`).join('   |   '))
      write(w.observations.length ? `Observed: ${w.observations.map((o) => `${enCode('obs', o.code)} (${o.seen} of ${o.total})`).join('; ')}` : en('p.noObs'))
    }
    if (w.note) write(`Note: ${w.note}`)
    y += 3
  }
  write(en('con.explain'), 9)
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.text(`Page ${i} of ${pages}`, 194, 290, { align: 'right' })
  }
  return doc
}
