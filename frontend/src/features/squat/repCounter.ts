import { Smoother } from './filters'

/**
 * Squat repetition counter: a state machine with hysteresis.
 *
 * Signal: hip descent ratio, which works the same from the front and from the side.
 *   descent = 1 − hipHeight / standingHipHeight
 * hipHeight is the vertical pixel distance from the hip(s) up from the ankle(s);
 * standingHipHeight is learned while the person stands (it follows slow changes
 * such as stepping closer, but is frozen during a rep). 0 = standing tall,
 * about 0.3 = knees near 90°, about 0.5–0.6 = thighs parallel.
 *
 *   standing ──(descent > 0.08)──▶ descending ──(descent ≥ 0.18 and slowing)──▶ bottom
 *       ▲                              │                                         │
 *       │                              └────(rises 0.03 from deepest point)──────┤
 *       │                                                                        ▼
 *       └────────────(descent < 0.05: rep counted if bottom was reached)──── ascending
 *
 * Entry and exit thresholds differ (0.08 vs 0.05), so jitter around one value
 * cannot flip the phase back and forth. A rep is counted once, only on the
 * return to standing after a real bottom, so it cannot be counted twice.
 * Losing the body mid-rep cancels the rep instead of guessing.
 */

export type SquatPhase = 'not-ready' | 'standing' | 'descending' | 'bottom' | 'ascending'

export const REP_THRESHOLDS = {
  /** Return below this to count as standing again. */
  standExit: 0.05,
  /** Go above this to start a rep. */
  descendEnter: 0.08,
  /** Minimum depth for a counted rep (about a half squat). */
  bottomMin: 0.18,
  /** Descent speed (per second) under which the person is treated as holding the bottom. */
  bottomSpeed: 0.15,
  /** Rise from the deepest point that marks the start of the way up. */
  riseFromPeak: 0.03,
  /** Dropping again by this much while rising counts as going back down (same rep). */
  redip: 0.04,
  /** Faster than this is treated as a glitch, not a squat. */
  minRepMs: 600,
  /** Slower than this is cancelled (for example the person walked away mid-rep). */
  maxRepMs: 12000,
  /** Tracking may drop out this long without cancelling the rep. */
  lostGraceMs: 400,
  /** Smoothing of the hip height signal. */
  smoothTauMs: 90,
  /** How quickly the standing reference follows the person while standing. */
  referenceTauMs: 2000,
} as const

export type RepEvent =
  | { type: 'rep-start'; t: number }
  | { type: 'bottom'; t: number; depth: number }
  /** bottomT: time of the deepest point (used for descent and ascent durations). */
  | { type: 'rep'; startT: number; bottomT: number; endT: number; peakDepth: number; count: number }
  | { type: 'shallow'; peakDepth: number }
  | { type: 'cancelled'; reason: 'tracking-lost' | 'too-fast' | 'too-slow' }

export class RepCounter {
  phase: SquatPhase = 'not-ready'
  count = 0
  /** Current descent ratio, or null when not tracking. */
  depth: number | null = null

  private readonly smoother = new Smoother(REP_THRESHOLDS.smoothTauMs)
  private readonly speedSmoother = new Smoother(120)
  private reference: number | null = null
  private lastT: number | null = null
  private lastDepth: number | null = null
  private lostSince: number | null = null
  private repStart = 0
  private peak = 0
  private peakT = 0
  private trough = 0
  private reachedBottom = false

  get inRep(): boolean {
    return this.phase === 'descending' || this.phase === 'bottom' || this.phase === 'ascending'
  }

  /** Feed one frame. hipHeight = null when the body is not reliably tracked. */
  update(hipHeight: number | null, t: number): RepEvent[] {
    const T = REP_THRESHOLDS
    const events: RepEvent[] = []

    if (hipHeight === null || !(hipHeight > 0)) {
      if (this.lostSince === null) this.lostSince = t
      if (this.phase !== 'not-ready' && t - this.lostSince > T.lostGraceMs) {
        if (this.inRep) events.push({ type: 'cancelled', reason: 'tracking-lost' })
        this.resetTracking()
      }
      return events
    }
    this.lostSince = null

    const h = this.smoother.push(hipHeight, t) as number
    if (this.reference === null || this.phase === 'not-ready') {
      this.reference = h
      this.phase = 'standing'
    }

    if (this.phase === 'standing') {
      // Learn the standing hip height: jump up at once, drift down slowly.
      if (h > this.reference) this.reference = h
      else if (this.lastT !== null) this.reference += (1 - Math.exp(-(t - this.lastT) / T.referenceTauMs)) * (h - this.reference)
    }

    const depth = Math.max(0, 1 - h / this.reference)
    const speed =
      this.lastT !== null && this.lastDepth !== null && t > this.lastT
        ? (this.speedSmoother.push((depth - this.lastDepth) / ((t - this.lastT) / 1000), t) ?? 0)
        : 0
    this.depth = depth
    this.lastDepth = depth
    this.lastT = t

    if (this.inRep && t - this.repStart > T.maxRepMs) {
      events.push({ type: 'cancelled', reason: 'too-slow' })
      this.phase = 'standing'
      this.reference = h
      return events
    }

    switch (this.phase) {
      case 'standing':
        if (depth > T.descendEnter) {
          this.phase = 'descending'
          this.repStart = t
          this.peak = depth
          this.peakT = t
          this.reachedBottom = false
          events.push({ type: 'rep-start', t })
        }
        break

      case 'descending':
        this.newPeak(depth, t)
        if (depth >= T.bottomMin) this.reachedBottom = true
        if (depth < T.standExit) this.finish(t, events)
        else if (this.peak - depth > T.riseFromPeak) {
          if (this.reachedBottom) events.push({ type: 'bottom', t, depth: this.peak })
          this.phase = 'ascending'
          this.trough = depth
        } else if (this.reachedBottom && speed <= T.bottomSpeed) {
          this.phase = 'bottom'
          events.push({ type: 'bottom', t, depth: this.peak })
        }
        break

      case 'bottom':
        this.newPeak(depth, t)
        if (depth < T.standExit) this.finish(t, events)
        else if (this.peak - depth > T.riseFromPeak) {
          this.phase = 'ascending'
          this.trough = depth
        }
        break

      case 'ascending':
        this.trough = Math.min(this.trough, depth)
        if (depth < T.standExit) this.finish(t, events)
        else if (depth - this.trough > T.redip) {
          this.phase = 'descending' // went back down: still the same rep
          this.newPeak(depth, t)
        }
        break
    }
    return events
  }

  private newPeak(depth: number, t: number) {
    if (depth > this.peak) {
      this.peak = depth
      this.peakT = t
    }
  }

  private finish(t: number, events: RepEvent[]) {
    const T = REP_THRESHOLDS
    if (!this.reachedBottom) events.push({ type: 'shallow', peakDepth: this.peak })
    else if (t - this.repStart < T.minRepMs) events.push({ type: 'cancelled', reason: 'too-fast' })
    else {
      this.count += 1
      events.push({ type: 'rep', startT: this.repStart, bottomT: this.peakT, endT: t, peakDepth: this.peak, count: this.count })
    }
    this.phase = 'standing'
    this.reachedBottom = false
  }

  private resetTracking() {
    this.phase = 'not-ready'
    this.depth = null
    this.reference = null
    this.lastT = null
    this.lastDepth = null
    this.reachedBottom = false
    this.smoother.reset()
    this.speedSmoother.reset()
  }
}
