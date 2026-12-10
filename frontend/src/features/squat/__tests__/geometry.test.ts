import { describe, expect, it } from 'vitest'
import { angleAt, inclinationFromVertical, meanOf, toPixels } from '../geometry'
import { Smoother } from '../filters'

describe('angleAt', () => {
  it('measures a right angle', () => {
    expect(angleAt({ x: 0, y: -1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(90)
  })
  it('measures a straight line as 180°', () => {
    expect(angleAt({ x: 0, y: -1 }, { x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(180)
  })
  it('measures 45°', () => {
    expect(angleAt({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 })).toBeCloseTo(45)
  })
  it('returns null for a zero-length segment', () => {
    expect(angleAt({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 })).toBeNull()
  })
  it('uses pixels, not normalised units, so aspect ratio does not distort angles', () => {
    // A true 45° line in a 1280x720 frame is not 45° in normalised units.
    const w = 1280
    const h = 720
    const a = toPixels({ x: 0.5 + 100 / w, y: 0.5 - 100 / h }, w, h)
    const b = toPixels({ x: 0.5, y: 0.5 }, w, h)
    const c = toPixels({ x: 0.5, y: 0.5 - 100 / h }, w, h)
    expect(angleAt(a, b, c)).toBeCloseTo(45)
  })
})

describe('inclinationFromVertical', () => {
  it('is 0 for an upright segment', () => {
    expect(inclinationFromVertical({ x: 10, y: 100 }, { x: 10, y: 0 })).toBeCloseTo(0)
  })
  it('is 45 for a diagonal, either direction', () => {
    expect(inclinationFromVertical({ x: 0, y: 100 }, { x: 100, y: 0 })).toBeCloseTo(45)
    expect(inclinationFromVertical({ x: 100, y: 100 }, { x: 0, y: 0 })).toBeCloseTo(45)
  })
})

describe('meanOf and Smoother', () => {
  it('ignores nulls', () => {
    expect(meanOf([1, null, 3])).toBe(2)
    expect(meanOf([null])).toBeNull()
  })
  it('smooths towards the input and resets on a gap', () => {
    const s = new Smoother(100)
    s.push(0, 0)
    let v = 0
    for (let t = 33; t < 1000; t += 33) v = s.push(10, t) as number
    expect(v).toBeCloseTo(10, 1)
    expect(s.push(null, 1000)).toBeNull()
    expect(s.push(5, 1033)).toBe(5)
  })
})
