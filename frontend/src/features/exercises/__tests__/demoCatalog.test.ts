import { describe, expect, it } from 'vitest'
import { EXERCISE_IDS } from '../types'
import { DEMOS, sessionPath, videoUrl, type ExerciseDemo } from '../demoCatalog'
import { EXERCISES } from '../registry'

describe('exercise demonstration catalogue', () => {
  it('has exactly one entry per camera exercise, matching the registry', () => {
    expect(Object.keys(DEMOS).sort()).toEqual([...EXERCISE_IDS].sort())
    for (const id of EXERCISE_IDS) expect(EXERCISES[id].id).toBe(id)
  })

  it('gives every exercise its own video file name (no shared clip)', () => {
    const files = Object.values(DEMOS).map((d) => d.video.file)
    expect(new Set(files).size).toBe(files.length)
    for (const f of files) expect(f).toMatch(/^[a-z]+\.mp4$/)
  })

  it('has beginner guidance for every exercise', () => {
    for (const d of Object.values(DEMOS)) {
      expect(d.steps.length, d.id).toBeGreaterThanOrEqual(2)
      expect(d.steps.length, d.id).toBeLessThanOrEqual(3)
      expect(d.mistakes.length, d.id).toBeGreaterThanOrEqual(2)
      expect(d.safety.trim(), d.id).not.toBe('')
      expect(d.target.trim(), d.id).not.toBe('')
      expect(d.equipment.trim(), d.id).not.toBe('')
    }
  })

  it('only squat is marked live; the others say experimental', () => {
    expect(DEMOS.squat.tracking).toBe('live')
    for (const d of Object.values(DEMOS).filter((x) => x.id !== 'squat')) expect(d.tracking, d.id).toBe('experimental')
  })

  it('returns no URL for a clip that has not been supplied, and never a guessed one', () => {
    const missing: ExerciseDemo = { ...DEMOS.squat, video: { file: 'squats.mp4', available: false } }
    expect(videoUrl(missing)).toBeNull()
    const present: ExerciseDemo = { ...DEMOS.squat, video: { file: 'squats.mp4', available: true } }
    expect(videoUrl(present)).toBe('/videos/exercises/squats.mp4')
  })

  it('sends Start Workout to the same exercise, keeping only a real yoga pose', () => {
    expect(sessionPath('squat')).toBe('/workout/squat')
    expect(sessionPath('squat', 'tree')).toBe('/workout/squat')
    expect(sessionPath('yoga')).toBe('/workout/yoga')
    expect(sessionPath('yoga', 'tree')).toBe('/workout/yoga?pose=tree')
    expect(sessionPath('yoga', '<script>')).toBe('/workout/yoga')
  })
})
