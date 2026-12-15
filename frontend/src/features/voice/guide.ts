import type { Key, Vars } from '../../i18n'
import type { ExerciseDef, Snapshot } from '../exercises/types'

export type Utterance = { key: Key; vars?: Vars } | { text: string }

/**
 * Decides what to say during a workout, so that speech stays short and never piles up:
 * every rep number, time milestones, why something was not counted, and one correction at a time.
 */
export class VoiceGuide {
  private reps = 0
  private misses = 0
  private mark = 0
  private lastCorrection = -Infinity
  private readonly cueAt = new Map<string, number>()
  private target = 0

  constructor(target: number) {
    this.target = target
  }

  next(s: Snapshot, mode: ExerciseDef['mode'], elapsedMs: number, now: number, corrections: boolean): Utterance | null {
    if (s.reps > this.reps) {
      this.reps = s.reps
      this.misses = s.miss?.n ?? this.misses
      return s.reps === this.target ? { key: 'w.targetReached' } : { text: String(s.reps) }
    }
    const step = mode === 'hold' ? 10 : 60
    const seconds = Math.floor((mode === 'hold' ? (s.holdMs ?? 0) : elapsedMs) / 1000)
    if (mode !== 'reps' && seconds >= (this.mark + 1) * step) {
      this.mark = Math.floor(seconds / step)
      return { text: String(mode === 'hold' ? this.mark * step : this.mark) }
    }
    if (!corrections) return null
    if (s.miss && s.miss.n > this.misses) {
      this.misses = s.miss.n
      this.lastCorrection = now
      return { key: `miss.${s.miss.code}` }
    }
    if (now - this.lastCorrection < 5000) return null
    const cue = s.issue ? null : s.cues.find((c) => now - (this.cueAt.get(c) ?? -Infinity) > 12000)
    const key: Key | null = s.issue && now - (this.cueAt.get(s.issue) ?? -Infinity) > 12000 && elapsedMs > 4000 ? `issue.${s.issue}` : cue ? `cue.${cue}` : null
    if (!key) return null
    this.cueAt.set(s.issue ?? cue!, now)
    this.lastCorrection = now
    return { key }
  }
}
