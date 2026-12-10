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
import { MODEL_FEATURE_NAMES, buildModelFeatures, repTrackingShare } from '../src/features/squat/modelFeatures'

interface Frame { t: number; w: number; h: number; lm: number[][] | null }
interface Expected { valid: boolean; kneeL: number | null; kneeR: number | null; inwardL: number | null; hipHeight: number | null; nearSide: string | null; kneeNear: number | null }
interface ExpectedSession {
  reps: number
  trackingShare: number
  features: Record<string, number | null>
  status: string
  label: string | null
  pBad: number | null
  repTimes: { start_ms: number; bottom_ms: number; end_ms: number }[]
}
interface Case { video_id: string; view: 'front' | 'side'; frames: Frame[]; expected: Expected[]; expectedReps: number; expectedSession: ExpectedSession }

const toLandmarks = (lm: number[][] | null): NormalizedLandmark[] | undefined =>
  lm ? lm.map(([x, y, z, visibility]) => ({ x, y, z, visibility })) : undefined

describe.each((fixture as { cases: Case[] }).cases)('$video_id', (c) => {
  it('per-frame validity, knee angles, knee inward and hip height match the Python port', () => {
    let checked = 0
    let mismatches = 0
    c.frames.forEach((f, i) => {
      const m = measureFrame(toLandmarks(f.lm), c.view, f.w, f.h, f.t, c.expected[i].nearSide as 'left' | 'right' | null)
      const e = c.expected[i]
      if (m.valid !== e.valid) mismatches += 1
      if (m.valid && e.valid) {
        checked += 1
        expect(m.hipHeight!).toBeCloseTo(e.hipHeight!, 1)
        if (c.view === 'front') {
          expect(m.front!.kneeAngle.left!).toBeCloseTo(e.kneeL!, 2)
          expect(m.front!.kneeAngle.right!).toBeCloseTo(e.kneeR!, 2)
          expect(m.front!.kneeInward.left).toBeCloseTo(e.inwardL!, 3)
        } else {
          expect(m.side!.side).toBe(e.nearSide)
          expect(m.side!.kneeAngle!).toBeCloseTo(e.kneeNear!, 2)
        }
      }
    })
    expect(mismatches).toBe(0)
    expect(checked).toBeGreaterThan(100)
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

  it('Phase 5: the app produces the same reps, session features and model result as the Python pipeline', () => {
    const e = c.expectedSession
    const a = new SquatAnalyzer(c.view, 0)
    for (const f of c.frames) a.push(toLandmarks(f.lm), f.t, f.w, f.h)
    const summary = a.finish()
    const reps = summary.repRecords
    expect(reps.length).toBe(e.reps)
    // bottom time (descent/ascent split) per rep, within one frame (~67 ms at 15 fps)
    reps.forEach((r, i) => {
      expect(Math.abs(r.descentMs - (e.repTimes[i].bottom_ms - e.repTimes[i].start_ms))).toBeLessThanOrEqual(1)
      expect(Math.abs(r.ascentMs - (e.repTimes[i].end_ms - e.repTimes[i].bottom_ms))).toBeLessThanOrEqual(1)
    })
    expect(repTrackingShare(reps)).toBeCloseTo(e.trackingShare, 6)
    const feats = buildModelFeatures(reps, c.view)
    for (const name of MODEL_FEATURE_NAMES) {
      const want = e.features[name]
      const got = feats[name]
      if (want === null) expect(got, name).toBeNull()
      else expect(Math.abs((got as number) - want), name).toBeLessThan(1e-4 * Math.max(1, Math.abs(want)))
    }
    expect(summary.model.status).toBe(e.status)
    expect(summary.model.label).toBe(e.label)
    if (e.pBad === null) expect(summary.model.pBad).toBeNull()
    else expect(Math.abs(summary.model.pBad! - e.pBad)).toBeLessThan(1e-4) // fixture landmarks are rounded to 6 decimals
  })
})
