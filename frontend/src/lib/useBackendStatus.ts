import { useEffect, useState } from 'react'
import { getBackendStatus, OFFLINE_STATUS, type BackendStatus } from './api'

/** What the backend can do right now (AI, SMS). `checked` is false until the first answer. */
export function useBackendStatus() {
  const [status, setStatus] = useState<BackendStatus>(OFFLINE_STATUS)
  const [checked, setChecked] = useState(false)
  useEffect(() => {
    let alive = true
    void getBackendStatus().then((s) => {
      if (alive) {
        setStatus(s)
        setChecked(true)
      }
    })
    return () => {
      alive = false
    }
  }, [])
  return { status, checked }
}
