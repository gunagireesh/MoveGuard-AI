import { useCallback, useEffect, useRef, useState } from 'react'
import { EXERCISES } from '../features/exercises/registry'
import type { Analyzer, ExerciseId, Snapshot, YogaPose } from '../features/exercises/types'
import type { CameraView } from '../features/pose/landmarks'
import { getProfile } from '../features/profile/profileStore'
import { fromSession, isWorthSaving, workouts } from '../features/workouts/store'
import type { WorkoutRecord } from '../features/workouts/types'
import type { PoseFrame } from './usePoseTracking'

const UI_UPDATE_MS = 200

export interface Finished {
  workout: WorkoutRecord
  saved: 'yes' | 'too-short' | 'storage-full'
}
interface Run {
  analyzer: Analyzer
  exercise: ExerciseId
  pose: YogaPose | null
  view: CameraView
  startedAt: Date
  /** performance.now() at the start, and total paused time. */
  start: number
  pausedMs: number
  pausedAt: number | null
}

/**
 * One camera workout. Frames are analysed as they arrive, the screen is refreshed 5 times a second.
 * Paused time is not exercise time. A pause in the middle of a movement cancels that movement.
 */
export function useWorkout(exercise: ExerciseId, view: CameraView, pose: YogaPose | null) {
  const run = useRef<Run | null>(null)
  const [state, setState] = useState<'idle' | 'running' | 'paused'>('idle')
  const [live, setLive] = useState<Snapshot | null>(null)
  const [elapsedMs, setElapsed] = useState(0)
  const [finished, setFinished] = useState<Finished | null>(null)

  const active = (r: Run, now = performance.now()) => (r.pausedAt ?? now) - r.start - r.pausedMs
  /** The analyzer's clock leaves a one-second gap per pause, so a half-done repetition is dropped, not guessed. */
  const gaps = useRef(0)
  const toAnalyzer = (r: Run, t: number) => t - r.pausedMs + gaps.current * 1000

  const handleFrame = useCallback((f: PoseFrame) => {
    const r = run.current
    if (r && r.pausedAt === null) r.analyzer.push(f.landmarks, toAnalyzer(r, f.timestamp), f.width, f.height)
  }, [])

  const start = useCallback(() => {
    const now = performance.now()
    gaps.current = 0
    run.current = { analyzer: EXERCISES[exercise].create(view, now, pose ?? undefined), exercise, pose, view, startedAt: new Date(), start: now, pausedMs: 0, pausedAt: null }
    setFinished(null)
    setElapsed(0)
    setLive(run.current.analyzer.snapshot(now))
    setState('running')
  }, [exercise, view, pose])

  const pause = useCallback(() => {
    const r = run.current
    if (!r || r.pausedAt !== null) return
    r.pausedAt = performance.now()
    setState('paused')
  }, [])

  const resume = useCallback(() => {
    const r = run.current
    if (!r || r.pausedAt === null) return
    r.pausedMs += performance.now() - r.pausedAt
    r.pausedAt = null
    gaps.current += 1
    setState('running')
  }, [])

  const finish = useCallback((): Finished | null => {
    const r = run.current
    if (!r) return null
    run.current = null
    const now = r.pausedAt ?? performance.now()
    const workout = fromSession({
      exercise: r.exercise, pose: r.pose, view: r.view, startedAt: r.startedAt, durationMs: active(r, now), targetReps: getProfile().settings.targetReps, result: r.analyzer.finish(toAnalyzer(r, now)),
    })
    const saved: Finished['saved'] = !isWorthSaving(workout) ? 'too-short' : workouts.put(workout) ? 'yes' : 'storage-full'
    const f = { workout, saved }
    setFinished(f)
    setLive(null)
    setState('idle')
    return f
  }, [])

  useEffect(() => {
    if (state !== 'running') return
    const id = window.setInterval(() => {
      const r = run.current
      if (!r) return
      const now = performance.now()
      setLive(r.analyzer.snapshot(toAnalyzer(r, now)))
      setElapsed(active(r, now))
    }, UI_UPDATE_MS)
    return () => window.clearInterval(id)
  }, [state])

  // Leaving the page saves what was measured so far.
  useEffect(
    () => () => {
      finish()
    },
    [finish],
  )

  return { state, live, elapsedMs, finished, handleFrame, start, pause, resume, finish, clearFinished: useCallback(() => setFinished(null), []) }
}
