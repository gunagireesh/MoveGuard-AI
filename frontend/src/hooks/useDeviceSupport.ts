import { useState } from 'react'

export interface DeviceSupport {
  checked: boolean
  secureContext: boolean
  cameraApi: boolean
  webgl: boolean
  isMobile: boolean
}

function detectSupport(): DeviceSupport {
  let webgl = false
  try {
    const canvas = document.createElement('canvas')
    webgl = Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    webgl = false
  }
  return {
    checked: true,
    secureContext: window.isSecureContext,
    cameraApi: typeof navigator.mediaDevices?.getUserMedia === 'function',
    webgl,
    isMobile: window.matchMedia('(pointer: coarse)').matches,
  }
}

/**
 * Real browser capability checks, run once on first render.
 * No camera permission is requested here.
 * - secureContext: camera access only works on https:// or localhost.
 * - cameraApi: navigator.mediaDevices.getUserMedia exists.
 * - webgl: needed later for GPU-accelerated pose detection.
 */
export function useDeviceSupport(): DeviceSupport {
  const [support] = useState(detectSupport)
  return support
}
