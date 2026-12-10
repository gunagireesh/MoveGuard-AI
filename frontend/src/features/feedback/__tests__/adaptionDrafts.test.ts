import { describe, expect, it } from 'vitest'
import { EXERCISE_LIBRARY, EXERCISES_FOR_OBSERVATION } from '../../squat/exerciseLibrary'
import { OBSERVATION_DEFS, TRACKING_TIPS } from '../feedbackEngine'
import draftsRaw from '../../../../../adaption/drafts/feedback_examples_draft.jsonl?raw'
import schemaRaw from '../../../../../adaption/schema/feedback_example.schema.json?raw'

/**
 * Checks the hand-written Adaption draft examples (adaption/drafts) against the feedback engine
 * and exercise library, so the drafts only use documented templates and exercises.
 */
// oxlint-disable-next-line typescript/no-explicit-any
type Row = any
const rows: Row[] = draftsRaw
  .split('\n')
  .filter((l) => l.trim())
  .map((l) => JSON.parse(l))
const schema: Row = JSON.parse(schemaRaw)

describe('Adaption draft examples', () => {
  it('exist, have unique ids and the schema fields', () => {
    expect(rows.length).toBeGreaterThanOrEqual(8)
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length)
    for (const r of rows) {
      for (const k of schema.required) expect(r).toHaveProperty(k)
      for (const k of schema.properties.input.required) expect(r.input).toHaveProperty(k)
      for (const k of schema.properties.metadata.required) expect(r.metadata).toHaveProperty(k)
      expect(Object.keys(r).sort()).toEqual([...schema.required].sort())
    }
  })

  it('are all marked as needing human review, with no reviewer or professional approval filled in', () => {
    for (const r of rows) {
      expect(r.metadata.review_status).toBe('pending_human_review')
      expect(r.metadata.reviewed_by).toBeNull()
      expect(r.metadata.review_date).toBeNull()
      expect(r.metadata.professional_approval).toBeNull()
      expect(r.metadata.data_origin).toContain('Not measured from a real person')
    }
  })

  it('use only the engine’s measurement labels and reference values', () => {
    for (const r of rows) {
      for (const f of r.input.findings) {
        const def = OBSERVATION_DEFS[f.observation_id as keyof typeof OBSERVATION_DEFS]
        expect(def).toBeDefined()
        expect(f.category).toBe(def.category)
        expect(f.measurement.label).toBe(def.measurementLabel)
        expect(f.measurement.reference).toBe(def.reference)
      }
      for (const t of r.input.tracking_tips) expect(TRACKING_TIPS).toContain(t)
    }
  })

  it('suggest only library exercises mapped to observed findings, and name exactly those in the response', () => {
    for (const r of rows) {
      const observed = r.input.findings.filter((f: { status: string }) => f.status === 'observed').map((f: { observation_id: string }) => f.observation_id)
      const allowed = new Set(observed.flatMap((o: keyof typeof EXERCISES_FOR_OBSERVATION) => EXERCISES_FOR_OBSERVATION[o]))
      for (const id of r.input.exercise_ids) expect(allowed.has(id)).toBe(true)
      for (const e of EXERCISE_LIBRARY) {
        const named = r.response.toLowerCase().includes(e.name.toLowerCase())
        expect(named, `${r.id}: ${e.name}`).toBe(r.input.exercise_ids.includes(e.id))
      }
      if (r.input.exercise_ids.length > 0) expect(r.response).toContain('not been reviewed by a qualified professional')
    }
  })

  it('make no diagnostic or injury claims', () => {
    for (const r of rows) expect(r.response.toLowerCase()).not.toMatch(/diagnos|injury risk|prevent|valgus|patholog|\bcure/)
  })

  it('schema enums match the engine and library', () => {
    const items = schema.properties.input.properties
    expect([...items.findings.items.properties.observation_id.enum].sort()).toEqual(Object.keys(OBSERVATION_DEFS).sort())
    expect([...items.exercise_ids.items.enum].sort()).toEqual(EXERCISE_LIBRARY.map((e) => e.id).sort())
  })
})
