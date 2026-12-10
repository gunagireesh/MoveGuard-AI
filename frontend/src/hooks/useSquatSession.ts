import { useCallback, useEffect, useRef, useState } from 'react'
import type { CameraView } from '../features/pose/landmarks'
import { SquatAnalyzer, type LiveSnapshot, type SessionSummary } from '../features/squat/analyzer'
import type { PoseFrame } from './usePoseTracking'
import { saveLastSession } from '../features/session/lastSession'

const UI_UPDATE_MS = 250

/**
 * Runs a squat session on the frames from usePoseTracking.
 * Analysis happens on every frame (handleFrame); the screen is refreshed 4 times a second.
 */
export function useSquatSession(view: CameraView) {
  const analyzerRef = useRef<SquatAnalyzer | null>(null)
  const [running, setRunning] = useState(false)
  const [live, setLive] = useState<LiveSnapshot | null>(null)
  const [summary, setSummary] = useState<SessionSummary | null>(null)

  const handleFrame = useCallback((frame: PoseFrame) => {
    analyzerRef.current?.push(frame.landmarks, frame.timestamp, frame.width, frame.height)
  }, [])

  const start = useCallback(() => {
    analyzerRef.current = new SquatAnalyzer(view, performance.now())
    setSummary(null)
    setLive(analyzerRef.current.snapshot(performance.now()))
    setRunning(true)
  }, [view])

  const finish = useCallback(() => {
    const analyzer = analyzerRef.current
    if (!analyzer) return
    analyzerRef.current = null
    const result = analyzer.finish(performance.now())
    saveLastSession(result)
    setSummary(result)
    setLive(null)
    setRunning(false)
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

  return { running, live, summary, handleFrame, start, finish, clearSummary }
}
