/**
 * Parity check: the app's TypeScript squat maths vs the Python port used for the dataset
 * (ml/scripts/squat_features.py), on REAL MediaPipe landmarks from the Mendeley squat dataset.
 * Regenerate the fixture with: ml\.venv\Scripts\python ml\tests\make_parity_fixture.py
 */
import { describe, expect, it } from 'vitest'
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import fixture from '../../ml/tests/fixtures/parity_real_landmarks.json'
import { measureFrame } from '../src/features/squat/measure'
import { RepCounter } from '../src/features/squat/repCounter'
import { SquatAnalyzer } from '../src/features/squat/analyzer'

interface Frame { t: number; w: number; h: number; lm: number[][] | null }
interface Expected { valid: boolean; kneeL: number | null; kneeR: number | null; inwardL: number | null; hipHeight: number | null }
interface Case { video_id: string; view: 'front' | 'side'; frames: Frame[]; expected: Expected[]; expectedReps: number }

const toLandmarks = (lm: number[][] | null): NormalizedLandmark[] | undefined =>
  lm ? lm.map(([x, y, z, visibility]) => ({ x, y, z, visibility })) : undefined

describe.each((fixture as { cases: Case[] }).cases)('$video_id', (c) => {
  it('per-frame validity, knee angles, knee inward and hip height match the Python port', () => {
    let mismatches = 0
    c.frames.forEach((f, i) => {
      const m = measureFrame(toLandmarks(f.lm), c.view, f.w, f.h, f.t)
      const e = c.expected[i]
      if (m.valid !== e.valid) mismatches += 1
      if (m.valid && e.valid) {
        expect(m.front!.kneeAngle.left!).toBeCloseTo(e.kneeL!, 2)
        expect(m.front!.kneeAngle.right!).toBeCloseTo(e.kneeR!, 2)
        expect(m.front!.kneeInward.left).toBeCloseTo(e.inwardL!, 3)
        expect(m.hipHeight!).toBeCloseTo(e.hipHeight!, 1)
      }
    })
    expect(mismatches).toBe(0)
  })

  it('the rep counter gives the same count as the Python port', () => {
    const counter = new RepCounter()
    for (const f of c.frames) {
      const m = measureFrame(toLandmarks(f.lm), c.view, f.w, f.h, f.t)
      counter.update(m.valid && !m.viewMismatch ? m.hipHeight : null, f.t)
    }
    expect(counter.count).toBe(c.expectedReps)
    expect(c.expectedReps).toBeGreaterThan(0)
  })

  it('the full app analyser counts the same reps on this real video', () => {
    const a = new SquatAnalyzer(c.view, 0)
    for (const f of c.frames) a.push(toLandmarks(f.lm), f.t, f.w, f.h)
    expect(a.finish().reps).toBe(c.expectedReps)
  })
})
