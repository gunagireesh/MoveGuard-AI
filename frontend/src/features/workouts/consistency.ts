import { mean, stdev } from '../exercises/common'
import type { Result } from '../exercises/types'
import type { Consistency, ConsistencyPart } from './types'

/**
 * Movement consistency indicator (0–100). It answers one question: how alike were the repetitions,
 * given how well the camera could see them? It is a plain weighted average with fixed, published
 * weights. It has not been validated clinically and says nothing about health or injury risk.
 *
 *   reps:  25% tracking, 25% depth alike, 20% tempo alike, 25% reps without a noted correction, 5% left/right alike
 *   holds: 30% tracking, 30% steadiness, 40% time without a noted correction
 * Parts that could not be measured are left out and the other weights are scaled up.
 */
export const MIN_REPS = 3
export const MIN_TRACKED = 0.6
export const MIN_HOLD_MS = 10000
const WEIGHT = {
  reps: { tracking: 25, depth: 25, tempo: 20, form: 25, balance: 5, steadiness: 0 },
  hold: { tracking: 30, steadiness: 30, form: 40, depth: 0, tempo: 0, balance: 0 },
} satisfies Record<string, Record<ConsistencyPart, number>>

const unit = (v: number) => Math.min(1, Math.max(0, v))
/** 1 when all values are equal, 0 when their spread reaches `worst` (share of the mean). */
const alike = (v: number[], worst: number) => unit(1 - stdev(v) / Math.max(1e-6, Math.abs(mean(v))) / worst)
const none = (reason: Consistency['reason']): Consistency => ({ score: null, parts: [], reason })

export function consistencyOf(r: Result, mode: 'reps' | 'hold' | 'time'): Consistency {
  if (mode === 'time') return none('not_measured')
  if (mode === 'reps' && r.repRecords.length < MIN_REPS) return none('few_reps')
  if (r.trackedShare < MIN_TRACKED) return none('tracking')
  if (mode === 'hold' && (r.holdMs ?? 0) < MIN_HOLD_MS) return none('short_hold')

  const parts: { code: ConsistencyPart; v: number }[] = [{ code: 'tracking', v: unit(r.trackedShare) }]
  if (mode === 'reps') {
    const reps = r.repRecords
    parts.push({ code: 'depth', v: alike(reps.map((x) => x.depth), 0.25) }, { code: 'tempo', v: alike(reps.map((x) => x.durationMs), 0.5) })
    parts.push({ code: 'form', v: reps.filter((x) => x.codes.length === 0).length / reps.length })
    const side = (s: 'left' | 'right') => reps.filter((x) => x.side === s).map((x) => x.depth)
    if (side('left').length >= 3 && side('right').length >= 3) parts.push({ code: 'balance', v: unit(1 - Math.abs(mean(side('left')) - mean(side('right'))) / 30) })
  } else {
    const sway = r.metrics.find((m) => m.code === 'sway')
    if (sway) parts.push({ code: 'steadiness', v: unit(1 - sway.value / 12) })
    parts.push({ code: 'form', v: unit(1 - 0.34 * r.observations.length) })
  }
  const w = WEIGHT[mode]
  const total = parts.reduce((s, p) => s + w[p.code], 0)
  return { score: Math.round((100 * parts.reduce((s, p) => s + p.v * w[p.code], 0)) / total), parts: parts.map((p) => ({ code: p.code, score: Math.round(p.v * 100) })), reason: null }
}
