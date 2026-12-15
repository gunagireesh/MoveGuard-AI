import { describe, expect, it } from 'vitest'
import { measurePiece, summarise } from '../acoustic'

const RATE = 48000
const tone = (hz: number, amp = 0.3) => Float32Array.from({ length: 2048 }, (_, i) => amp * (Math.sin((2 * Math.PI * hz * i) / RATE) + 0.4 * Math.sin((4 * Math.PI * hz * i) / RATE)))

describe('experimental voice numbers', () => {
  it.each([110, 180, 250])('finds a pitch of %i Hz', (hz) => expect(Math.abs(measurePiece(tone(hz), RATE).pitchHz! - hz)).toBeLessThan(hz * 0.03))
  it('finds no pitch in silence or noise', () => {
    expect(measurePiece(new Float32Array(2048), RATE).pitchHz).toBeNull()
    let seed = 7
    const noise = Float32Array.from({ length: 2048 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.5)
    expect(measurePiece(noise, RATE).pitchHz).toBeNull()
  })
  it('gives numbers for speech with pauses, and nothing for silence or a few seconds', () => {
    const talk = measurePiece(tone(150), RATE)
    const quiet = { db: -70, pitchHz: null }
    const pieces = Array.from({ length: 100 }, (_, i) => (i % 4 === 0 ? quiet : talk))
    expect(summarise(pieces, 10)).toMatchObject({ pauseShare: 0.25, seconds: 10 })
    expect(Math.abs(summarise(pieces, 10)!.pitchHz! - 150)).toBeLessThan(5)
    expect(summarise(Array(100).fill(quiet), 10)).toBeNull()
    expect(summarise(pieces, 3)).toBeNull()
  })
})
