import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { isVisible, LM } from '../pose/landmarks'

/**
 * Opt-in help gesture: one hand held clearly above the head for two seconds while upright.
 * It only opens the question "Do you need help?". Nothing is ever called or sent from here.
 * Frames where the body cannot be seen reset it, so losing the picture can never count as the gesture.
 * Experimental: tested on synthetic movements only.
 */
export const GESTURE = { holdMs: 2000, maxGapMs: 400, cooldownMs: 10000, aboveHead: 0.15 } as const

export class HelpGesture {
  private since: number | null = null
  private last = 0
  private quietUntil = 0
  private needRelease = false

  /** Returns how far the hold is (0 to 1). 1 is returned once, when the question should open. */
  push(lm: NormalizedLandmark[] | undefined, t: number): number {
    const raised = this.isRaised(lm)
    const gap = t - this.last > GESTURE.maxGapMs
    this.last = t
    if (raised === false) this.needRelease = false
    if (!raised || gap || this.needRelease || t < this.quietUntil) {
      this.since = null
      return 0
    }
    this.since ??= t
    const share = (t - this.since) / GESTURE.holdMs
    if (share < 1) return share
    this.since = null
    this.needRelease = true
    this.quietUntil = t + GESTURE.cooldownMs
    return 1
  }
  reset() {
    this.since = null
    this.needRelease = false
    this.quietUntil = 0
  }

  /** null = cannot tell. */
  private isRaised(lm: NormalizedLandmark[] | undefined): boolean | null {
    if (lm?.length !== 33) return null
    const need = [LM.leftShoulder, LM.rightShoulder, LM.leftHip, LM.rightHip, LM.nose]
    if (!need.every((i) => isVisible(lm[i]))) return null
    const shoulderY = (lm[LM.leftShoulder].y + lm[LM.rightShoulder].y) / 2
    const torso = (lm[LM.leftHip].y + lm[LM.rightHip].y) / 2 - shoulderY
    if (torso < 0.08) return null // lying, bent over or upside down
    return ([[LM.leftWrist, LM.leftElbow, LM.leftShoulder], [LM.rightWrist, LM.rightElbow, LM.rightShoulder]] as const).some(
      ([w, e, s]) => isVisible(lm[w]) && isVisible(lm[e]) && lm[w].y < lm[LM.nose].y - GESTURE.aboveHead * torso && lm[e].y < lm[s].y,
    )
  }
}
