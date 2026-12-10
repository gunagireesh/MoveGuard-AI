import type { SquatPhase } from './repCounter'
import type { TrackingQuality } from './analyzer'

export const PHASE_LABEL: Record<SquatPhase, string> = {
  'not-ready': 'Waiting for tracking',
  standing: 'Standing',
  descending: 'Going down',
  bottom: 'Bottom',
  ascending: 'Coming up',
}

export const QUALITY_LABEL: Record<TrackingQuality, string> = {
  good: 'Good',
  partial: 'Partial',
  none: 'No person',
  'wrong-view': 'Wrong view',
}

export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function formatAngle(v: number | null): string {
  return v === null ? '—' : `${Math.round(v)}°`
}

export function formatPercent(share: number | null): string {
  return share === null ? '—' : `${Math.round(share * 100)}%`
}
