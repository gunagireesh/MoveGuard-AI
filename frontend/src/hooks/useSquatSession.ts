import { useCallback, useEffect, useRef, useState } from 'react'
import type { CameraView } from '../features/pose/landmarks'
import { SquatAnalyzer, type LiveSnapshot, type SessionSummary } from '../features/squat/analyzer'
import type { PoseFrame } from './usePoseTracking'
import { saveLastSession } from '../features/session/lastSession'
import { addToHistory } from '../features/history/history'

const UI_UPDATE_MS = 250

/**
 * Runs a squat session on the frames from usePoseTracking.
 * Analysis happens on every frame (handleFrame); the screen is refreshed 4 times a second.
 * While paused (safety check-in), frames are ignored; the session clock keeps running.
 */
export function useSquatSession(view: CameraView, targetReps: number | null = null) {
  const analyzerRef = useRef<SquatAnalyzer | null>(null)
  const pausedRef = useRef(false)
  const targetRef = useRef(targetReps)
  const [running, setRunning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [live, setLive] = useState<LiveSnapshot | null>(null)
  const [summary, setSummary] = useState<SessionSummary | null>(null)

  useEffect(() => {
    targetRef.current = targetReps
  }, [targetReps])

  const handleFrame = useCallback((frame: PoseFrame) => {
    if (pausedRef.current) return
    analyzerRef.current?.push(frame.landmarks, frame.timestamp, frame.width, frame.height)
  }, [])

  const start = useCallback(() => {
    analyzerRef.current = new SquatAnalyzer(view, performance.now())
    pausedRef.current = false
    setPaused(false)
    setSummary(null)
    setLive(analyzerRef.current.snapshot(performance.now()))
    setRunning(true)
  }, [view])

  const finish = useCallback(() => {
    const analyzer = analyzerRef.current
    if (!analyzer) return
    analyzerRef.current = null
    pausedRef.current = false
    const result = analyzer.finish(performance.now())
    saveLastSession(result)
    addToHistory(result, targetRef.current)
    setSummary(result)
    setLive(null)
    setPaused(false)
    setRunning(false)
  }, [])

  const pause = useCallback(() => {
    if (!analyzerRef.current) return
    pausedRef.current = true
    setPaused(true)
  }, [])

  const resume = useCallback(() => {
    pausedRef.current = false
    setPaused(false)
  }, [])

  const clearSummary = useCallback(() => setSummary(null), [])

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      const a = analyzerRef.current
      if (a) setLive(a.snapshot(performance.now()))
    }, UI_UPDATE_MS)
    return () => window.clearInterval(id)
  }, [running])

  return { running, paused, live, summary, handleFrame, start, finish, pause, resume, clearSummary }
}
