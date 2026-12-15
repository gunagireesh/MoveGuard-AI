import { describe, expect, it } from 'vitest'
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { LM } from '../../pose/landmarks'
import { isUrgent } from '../discomfort'
import { GESTURE, HelpGesture } from '../gesture'

/** Upright person; `hand` is the height of the left wrist (0 = top of the picture). */
function person(hand: number, torso = 0.25): NormalizedLandmark[] {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }))
  lm[LM.nose].y = 0.2
  lm[LM.leftShoulder].y = lm[LM.rightShoulder].y = 0.3
  lm[LM.leftHip].y = lm[LM.rightHip].y = 0.3 + torso
  for (const i of [LM.leftElbow]) lm[i].y = (hand + 0.3) / 2
  lm[LM.leftWrist].y = hand
  lm[LM.rightWrist].y = 0.55
  lm[LM.rightElbow].y = 0.45
  return lm
}
const play = (g: HelpGesture, frame: (t: number) => NormalizedLandmark[] | undefined, from: number, to: number) => {
  let fired = 0
  for (let t = from; t <= to; t += 50) if (g.push(frame(t), t) >= 1) fired++
  return fired
}

describe('raise an arm for help', () => {
  it('opens the question once after two seconds', () => {
    const g = new HelpGesture()
    expect(play(g, () => person(0.02), 0, GESTURE.holdMs - 100)).toBe(0)
    expect(play(g, () => person(0.02), GESTURE.holdMs - 50, 30000)).toBe(1)
  })
  it('a short wave or a low hand does nothing', () => {
    expect(play(new HelpGesture(), (t) => person(t % 1500 < 1000 ? 0.02 : 0.5), 0, 20000)).toBe(0)
    expect(play(new HelpGesture(), () => person(0.4), 0, 20000)).toBe(0)
  })
  it('losing the picture never counts and starts the time again', () => {
    expect(play(new HelpGesture(), () => undefined, 0, 20000)).toBe(0)
    expect(play(new HelpGesture(), (t) => (t % 1500 < 200 ? undefined : person(0.02)), 0, 20000)).toBe(0)
    const g = new HelpGesture()
    g.push(person(0.02), 0)
    expect(g.push(person(0.02), 5000)).toBe(0) // five seconds without frames
  })
  it('lying down or bending over cannot trigger it', () => {
    expect(play(new HelpGesture(), () => person(0.02, 0.02), 0, 20000)).toBe(0)
  })
})

describe('discomfort advice', () => {
  it('is urgent for severe reports, dizziness and breathing, at any severity', () => {
    expect(isUrgent({ kind: 'knee', severity: 'severe' })).toBe(true)
    expect(isUrgent({ kind: 'dizziness', severity: 'mild' })).toBe(true)
    expect(isUrgent({ kind: 'breathing', severity: 'mild' })).toBe(true)
    expect(isUrgent({ kind: 'knee', severity: 'mild' })).toBe(false)
  })
})
