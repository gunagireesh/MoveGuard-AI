import { describe, expect, it } from 'vitest'
import { FRAME_MS, H, makePose, squatSchedule, W } from '../../squat/__tests__/poseFixtures'
import { EXERCISES, getExercise } from '../registry'
import { EXERCISE_IDS } from '../types'

describe('squat in the common interface', () => {
  it('gives the same count as the squat analyzer and keeps its full summary', () => {
    const a = EXERCISES.squat.create('front', 0)
    const s = squatSchedule(4)
    for (let t = 0; t <= s.total; t += FRAME_MS) a.push(makePose({ q: s.q(t), view: 'front', valgusLeft: 45 }), t, W, H)
    const r = a.finish(s.total)
    expect(r.reps).toBe(4)
    expect(r.squat?.repRecords).toHaveLength(4)
    expect(r.observations.find((o) => o.code === 'knees_in')?.seen).toBe(4)
    expect(a.snapshot(s.total).squat?.reps).toBe(4)
  })
})

describe('registry', () => {
  it('every module survives empty frames and reports no person', () => {
    for (const id of EXERCISE_IDS) {
      const a = EXERCISES[id].create(EXERCISES[id].views[0], 0)
      for (let t = 0; t < 1000; t += 33) a.push(undefined, t, W, H)
      expect(a.snapshot(1000).issue, id).toBe('no_person')
      const r = a.finish(1000)
      expect([r.reps, r.trackedShare, r.observations.length], id).toEqual([0, 0, 0])
    }
  })
  it('unknown names are not exercises', () => {
    expect(getExercise('burpee')).toBeNull()
    expect(getExercise('toString')).toBeNull()
  })
})
