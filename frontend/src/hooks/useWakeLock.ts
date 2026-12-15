import { useEffect } from 'react'

/** Keeps the screen on while the camera runs, where the browser supports it. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let off = false
    const take = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then((l) => {
        if (off) void l.release()
        else lock = l
      }, () => undefined) // refused, for example in battery saver: the workout still works
    }
    take()
    document.addEventListener('visibilitychange', take)
    return () => {
      off = true
      document.removeEventListener('visibilitychange', take)
      void lock?.release()
    }
  }, [on])
}
