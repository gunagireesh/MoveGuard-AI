import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { describe, expect, it } from 'vitest'
import { FramingGuide, userDirection, type Advice } from '../framing'

/** 33 landmarks. `height` is the body's share of the frame, `cx` its horizontal centre. */
function body({ height = 0.7, cx = 0.5, hideLower = false, lowerY }: { height?: number; cx?: number; hideLower?: boolean; lowerY?: number } = {}): NormalizedLandmark[] {
  const top = (1 - height) / 2
  return Array.from({ length: 33 }, (_, i) => {
    const lower = i >= 25
    return {
      x: cx,
      y: lower && lowerY !== undefined ? lowerY : top + height * (i / 32),
      z: 0,
      visibility: hideLower && lower ? 0 : 1,
    }
  })
}

/** Feeds frames every 100 ms for `ms` and returns what was spoken, with its time. */
function run(g: FramingGuide, frames: (t: number) => NormalizedLandmark[] | undefined, ms: number, mirrored = true, start = 0) {
  const said: { t: number; advice: Advice }[] = []
  for (let t = start; t <= start + ms; t += 100) {
    const a = g.observe({ landmarks: frames(t), view: 'front', mirrored, t })
    if (a) said.push({ t, advice: a })
  }
  return said
}

describe('camera-position guidance', () => {
  it('says nothing for an unreliable or empty frame', () => {
    const g = new FramingGuide()
    expect(run(g, () => undefined, 6000)).toEqual([])
  })

  it('says "far" when the body fills the frame, and only after the advice has held', () => {
    const g = new FramingGuide()
    const said = run(g, () => body({ height: 0.97 }), 3000)
    expect(said).toHaveLength(1)
    expect(said[0].advice).toBe('far')
    expect(said[0].t).toBeGreaterThanOrEqual(1500)
  })

  it('says "close" when the body is small in the frame', () => {
    const g = new FramingGuide()
    expect(run(g, () => body({ height: 0.3 }), 3000).map((s) => s.advice)).toEqual(['close'])
  })

  it('says "far" when required parts are cut off by the bottom edge (too close)', () => {
    const g = new FramingGuide()
    expect(run(g, () => body({ height: 0.8, hideLower: true, lowerY: 0.995 }), 3000).map((s) => s.advice)).toEqual(['far'])
  })

  it('says "keep your entire body visible" when parts are hidden inside the frame', () => {
    const g = new FramingGuide()
    expect(run(g, () => body({ hideLower: true }), 3000).map((s) => s.advice)).toEqual(['visible'])
  })

  it('does not repeat the same instruction', () => {
    const g = new FramingGuide()
    expect(run(g, () => body({ height: 0.3 }), 8000).map((s) => s.advice)).toEqual(['close'])
  })

  it('says the position is good once, and then stops positioning advice', () => {
    const g = new FramingGuide()
    const said = run(g, () => body({ height: 0.7, cx: 0.5 }), 3000)
    expect(said.map((s) => s.advice)).toEqual(['good'])
    // Moving out of position after that does not produce positioning speech.
    expect(run(g, () => body({ height: 0.3 }), 6000, true, 4000)).toEqual([])
  })

  it('tells the person to move right when the picture is mirrored and they are on its left', () => {
    const g = new FramingGuide()
    expect(run(g, () => body({ cx: 0.3 }), 3000, true).map((s) => s.advice)).toEqual(['right'])
  })

  it('tells the person to move left when they are on the right of a raw (unmirrored) picture', () => {
    const g = new FramingGuide()
    expect(run(g, () => body({ cx: 0.7 }), 3000, false).map((s) => s.advice)).toEqual(['right'])
  })

  it('says "tracking trouble" after the person has been lost for a while', () => {
    const g = new FramingGuide()
    run(g, () => body({ height: 0.7 }), 2000)
    expect(run(g, () => undefined, 6000, true, 2100).map((s) => s.advice)).toEqual(['track'])
  })
})

describe('left and right for the person', () => {
  it('matches the picture for a mirrored camera and swaps it for a raw one', () => {
    expect(userDirection('right', true)).toBe('right')
    expect(userDirection('right', false)).toBe('left')
    expect(userDirection('left', true)).toBe('left')
    expect(userDirection('left', false)).toBe('right')
  })
})
