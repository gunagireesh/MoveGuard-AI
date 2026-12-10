import { useCallback, useEffect, useRef, useState } from 'react'

export type CameraStatus = 'idle' | 'requesting' | 'live' | 'error'

export type CameraErrorKind = 'insecure' | 'unsupported' | 'denied' | 'not-found' | 'in-use' | 'disconnected' | 'unknown'

export interface CameraError {
  kind: CameraErrorKind
  title: string
  hint: string
}

export interface CameraDevice {
  deviceId: string
  label: string
}

const ERRORS: Record<CameraErrorKind, Omit<CameraError, 'kind'>> = {
  insecure: {
    title: 'Camera needs a secure connection',
    hint: 'Open the app on http://localhost:5173 on this computer, or start it with "npm run dev:phone" and use the https:// address on your phone.',
  },
  unsupported: {
    title: 'This browser cannot use the camera',
    hint: 'Use a current version of Chrome, Edge or Safari.',
  },
  denied: {
    title: 'Camera permission was blocked',
    hint: 'Click the camera or lock icon in the address bar, set Camera to Allow, then press Retry. On a phone, check the browser’s site settings.',
  },
  'not-found': {
    title: 'No camera found',
    hint: 'Connect a camera or choose a different one, then press Retry.',
  },
  'in-use': {
    title: 'The camera is busy',
    hint: 'Another app (for example Camera, Zoom or Teams) may be using it. Close that app, then press Retry.',
  },
  disconnected: {
    title: 'The camera stopped',
    hint: 'It may have been unplugged or taken by another app. Press Retry.',
  },
  unknown: {
    title: 'The camera could not start',
    hint: 'Press Retry. If it keeps failing, reload the page.',
  },
}

function cameraError(kind: CameraErrorKind): CameraError {
  return { kind, ...ERRORS[kind] }
}

function mapError(err: unknown): CameraError {
  const name = err instanceof DOMException || err instanceof Error ? err.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
    case 'PermissionDeniedError':
      return cameraError('denied')
    case 'NotFoundError':
    case 'OverconstrainedError':
    case 'DevicesNotFoundError':
      return cameraError('not-found')
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return cameraError('in-use')
    default:
      return cameraError('unknown')
  }
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop())
}

/**
 * Owns the camera stream. Permission is only requested when start() is called,
 * and every track is stopped on stop() and when the component unmounts.
 */
export function useCamera() {
  const streamRef = useRef<MediaStream | null>(null)
  const requestIdRef = useRef(0)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [status, setStatus] = useState<CameraStatus>('idle')
  const [error, setError] = useState<CameraError | null>(null)
  const [devices, setDevices] = useState<CameraDevice[]>([])
  const [activeDeviceId, setActiveDeviceId] = useState<string | undefined>()
  const [facingMode, setFacingMode] = useState<string | undefined>()

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    const all = await navigator.mediaDevices.enumerateDevices()
    const cams = all.filter((d) => d.kind === 'videoinput' && d.deviceId)
    setDevices(cams.map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` })))
  }, [])

  const release = useCallback(() => {
    stopStream(streamRef.current)
    streamRef.current = null
    setStream(null)
  }, [])

  const stop = useCallback(() => {
    requestIdRef.current += 1 // cancels any start() still waiting for permission
    release()
    setStatus('idle')
    setError(null)
  }, [release])

  const start = useCallback(
    async (deviceId?: string) => {
      if (!window.isSecureContext) {
        setError(cameraError('insecure'))
        setStatus('error')
        return false
      }
      if (typeof navigator.mediaDevices?.getUserMedia !== 'function') {
        setError(cameraError('unsupported'))
        setStatus('error')
        return false
      }

      const requestId = ++requestIdRef.current
      release()
      setError(null)
      setStatus('requesting')

      const size = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
      try {
        const next = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: deviceId ? { ...size, deviceId: { exact: deviceId } } : { ...size, facingMode: 'user' },
        })
        if (requestId !== requestIdRef.current) {
          stopStream(next) // a newer start() or stop() happened meanwhile
          return false
        }
        const track = next.getVideoTracks()[0]
        const settings = track?.getSettings() ?? {}
        track?.addEventListener('ended', () => {
          if (streamRef.current !== next) return
          release()
          setError(cameraError('disconnected'))
          setStatus('error')
        })
        streamRef.current = next
        setStream(next)
        setActiveDeviceId(settings.deviceId ?? deviceId)
        setFacingMode(settings.facingMode)
        setStatus('live')
        await refreshDevices() // labels are only available after permission is granted
        return true
      } catch (err) {
        if (requestId !== requestIdRef.current) return false
        console.warn('[camera] getUserMedia failed', err)
        setError(mapError(err))
        setStatus('error')
        return false
      }
    },
    [release, refreshDevices],
  )

  useEffect(() => {
    const md = navigator.mediaDevices
    const onChange = () => {
      void refreshDevices()
    }
    md?.addEventListener?.('devicechange', onChange)
    return () => {
      md?.removeEventListener?.('devicechange', onChange)
      stopStream(streamRef.current) // leaving the page always releases the camera
      streamRef.current = null
    }
  }, [refreshDevices])

  return { stream, status, error, devices, activeDeviceId, facingMode, start, stop }
}
