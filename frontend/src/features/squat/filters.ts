/**
 * Time-based exponential smoothing. MediaPipe landmarks jitter by a few pixels
 * from frame to frame; smoothing stops that jitter from flipping the squat phase.
 *
 *   α = 1 − exp(−Δt / τ)
 *   smoothed = smoothed + α · (value − smoothed)
 *
 * Using Δt (not a fixed α) keeps the behaviour the same at 15 or 30 frames per second.
 */
export class Smoother {
  private value: number | null = null
  private lastT: number | null = null
  private readonly tauMs: number

  constructor(tauMs: number) {
    this.tauMs = tauMs
  }

  /** Adds a sample. A null sample resets the filter, so a gap never blends old and new data. */
  push(value: number | null, t: number): number | null {
    if (value === null || !Number.isFinite(value)) {
      this.reset()
      return null
    }
    if (this.value === null || this.lastT === null) {
      this.value = value
    } else {
      const dt = Math.max(0, t - this.lastT)
      const alpha = 1 - Math.exp(-dt / this.tauMs)
      this.value += alpha * (value - this.value)
    }
    this.lastT = t
    return this.value
  }

  get current(): number | null {
    return this.value
  }

  reset() {
    this.value = null
    this.lastT = null
  }
}
