import type { Key } from '../../i18n'

/** Praise rotates through these, one per two counted repetitions. */
const PRAISE: Key[] = ['coach.p1', 'coach.p2', 'coach.p3', 'coach.p4']

/**
 * Repetition milestones for one set. Counts only completed repetitions. One message per change, at most.
 * When praise and "two more" fall on the same repetition, "two more" wins.
 */
export class Milestones {
  private readonly target: number
  private readonly every: number
  private last = 0
  private twoSaid = false
  private doneSaid = false

  /** target 0 = no target (no target messages). every = praise interval, default 2. */
  constructor(target: number, every = 2) {
    this.target = target
    this.every = every
  }

  /** `valid` is the completed repetitions so far. `clean` is false when a fault was active at that repetition. */
  onReps(valid: number, clean: boolean): Key | null {
    if (valid <= this.last) return null
    this.last = valid
    if (this.target > 0 && valid >= this.target) {
      if (this.doneSaid) return null
      this.doneSaid = true
      return 'coach.done'
    }
    if (this.target > 0 && valid > 0 && this.target - valid === 2 && !this.twoSaid) {
      this.twoSaid = true
      return 'coach.two1'
    }
    if (valid % this.every === 0) {
      const n = valid / this.every
      return clean ? PRAISE[(n - 1) % PRAISE.length] : 'coach.counted'
    }
    return null
  }
}
