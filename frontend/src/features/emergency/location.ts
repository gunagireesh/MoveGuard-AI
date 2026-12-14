import type { LatLng } from './emergencyMessage'

export type LocationResult =
  | { status: 'ok'; loc: LatLng; accuracyM: number | null }
  | { status: 'not-consented' | 'unsupported' | 'denied' | 'unavailable' | 'timeout' }

/**
 * Asks the browser for the current position ONLY when called (at an emergency, or when the user
 * tests it in settings), and only if the user consented. Never tracked in the background.
 */
export function getLocation(consented: boolean, timeoutMs = 10000): Promise<LocationResult> {
  if (!consented) return Promise.resolve({ status: 'not-consented' })
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return Promise.resolve({ status: 'unsupported' })
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const { latitude, longitude, accuracy } = p.coords
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) resolve({ status: 'unavailable' })
        else resolve({ status: 'ok', loc: { lat: latitude, lng: longitude }, accuracyM: Number.isFinite(accuracy) ? accuracy : null })
      },
      (err) => resolve({ status: err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable' }),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    )
  })
}

export const LOCATION_TEXT: Record<LocationResult['status'], string> = {
  ok: 'Location obtained',
  'not-consented': 'Location not shared (you have not allowed it in Safety settings)',
  unsupported: 'Location not available in this browser',
  denied: 'Location permission was denied in the browser',
  unavailable: 'Location could not be determined',
  timeout: 'Location request timed out',
}
