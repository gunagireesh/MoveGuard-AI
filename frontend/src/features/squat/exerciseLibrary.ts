import type { ObservationId } from './observations'

/**
 * Curated exercise library (Phase 6A).
 *
 * Common, general bodyweight exercises offered as ideas to practise. They are
 * GENERAL EDUCATIONAL GUIDANCE ONLY: not treatment, not a rehabilitation plan,
 * and not reviewed by a qualified professional yet (see `review`). No entry
 * claims that an exercise prevents or treats injury, and no evidence is cited
 * because none has been checked for this project.
 *
 * Every exercise lists which feedback categories and observations it relates to,
 * so the feedback engine can say why it is suggested. Documented in
 * docs/EXERCISE_LIBRARY.md.
 */

/** The six observation categories used by the feedback engine. */
export type FeedbackCategory = 'knee-alignment' | 'depth' | 'trunk-lean' | 'left-right' | 'heel' | 'tracking'

export interface ExerciseReview {
  /** Where the content comes from. Honest description, no invented citations. */
  basis: string
  status: 'not-reviewed' | 'reviewed'
  /** Name and role of the qualified reviewer. Null until a real review happens. */
  reviewer: string | null
  reviewedOn: string | null
}

export interface Exercise {
  id: string
  name: string
  /** Movement or body area the exercise practises. */
  targetMovement: string
  /** Simple step-by-step instructions. */
  instructions: string[]
  /** One-line summary of the instructions (shown in compact lists). */
  how: string
  /** Intended purpose, in plain language. */
  purpose: string
  /** Short reason line kept for the Phase 3 summary (same meaning as purpose). */
  why: string
  /** Feedback categories this exercise relates to. */
  categories: FeedbackCategory[]
  /** Observations it relates to (used for ranking). */
  relevantTo: ObservationId[]
  /** Safety precautions shown with every suggestion. */
  safety: string[]
  review: ExerciseReview
}

export const LIBRARY_VERSION = '1.0.0-draft'

/** Shown with every exercise suggestion. */
export const EXERCISE_GUIDANCE_NOTICE =
  'General educational guidance only. These exercises have not been reviewed by a qualified professional for MoveGuard AI. They are not treatment and do not prevent or fix injuries. Stop if anything hurts, and ask a physiotherapist or qualified coach if you have pain or a health condition.'

const BASIS = 'Common bodyweight exercise, described in general terms by the MoveGuard AI project team (AI-assisted draft). No specific source or study is cited.'
const UNREVIEWED: ExerciseReview = { basis: BASIS, status: 'not-reviewed', reviewer: null, reviewedOn: null }

const GENERAL_SAFETY = 'Stop if you feel pain, dizziness or unusual discomfort.'

export const EXERCISE_LIBRARY: Exercise[] = [
  {
    id: 'box-squat',
    name: 'Squat to a chair or box',
    targetMovement: 'Squat depth and control on the way down',
    instructions: [
      'Stand in front of a sturdy chair or box that will not slide, feet about hip-width apart.',
      'Sit back slowly until you lightly touch the seat. Do not drop onto it.',
      'Stand back up, keeping your knees in line with your feet.',
      'Do 2 sets of 8, slow and controlled.',
    ],
    how: 'Stand in front of a sturdy chair, sit back until you lightly touch it, then stand up. 2 sets of 8, slow and controlled.',
    purpose: 'Gives a consistent target depth and lets you practise a slow, controlled descent.',
    why: 'Gives a consistent target depth and helps practise a controlled descent.',
    categories: ['depth', 'trunk-lean', 'knee-alignment'],
    relevantTo: ['depth-above-parallel', 'trunk-lean', 'knee-inward-left', 'knee-inward-right'],
    safety: ['Use a stable chair or box placed against a wall.', 'Choose a seat height you can stand up from without using your hands.', GENERAL_SAFETY],
    review: UNREVIEWED,
  },
  {
    id: 'knee-to-wall',
    name: 'Knee-to-wall ankle mobility',
    targetMovement: 'Ankle bend (knee moving forward over the foot)',
    instructions: [
      'Face a wall in a half-kneeling position, front foot about a hand’s width from the wall.',
      'Keep the front heel on the floor and gently move the knee toward the wall.',
      'Return and repeat. Do 10 per side.',
    ],
    how: 'Face a wall in a half-kneeling position, front foot a hand’s width away. Push the knee toward the wall with the heel down. 10 per side.',
    purpose: 'Practises moving the knee forward over the foot with the heel down. Limited ankle bend is one possible reason for heel lift, shallow depth or forward lean, but the camera cannot tell which reason applies to you.',
    why: 'Ankle mobility is often linked to squat depth, heel lift and forward lean.',
    categories: ['heel', 'depth', 'trunk-lean'],
    relevantTo: ['heel-lift', 'depth-above-parallel', 'trunk-lean'],
    safety: ['Move gently; you should feel a stretch, not pain.', 'Use a cushion under the back knee if kneeling is uncomfortable.', GENERAL_SAFETY],
    review: UNREVIEWED,
  },
  {
    id: 'calf-stretch',
    name: 'Standing calf stretch',
    targetMovement: 'Back of the lower leg',
    instructions: [
      'Stand with your hands on a wall and one leg stepped back.',
      'Keep the back heel on the floor and the back knee straight. Hold 30 seconds.',
      'Repeat with the back knee slightly bent. Then switch sides.',
    ],
    how: 'Hands on a wall, one leg back with the heel on the floor and knee straight. Hold 30 seconds per side, then repeat with the knee slightly bent.',
    purpose: 'A general stretch for the back of the lower leg, which is involved in keeping the heel down as you squat.',
    why: 'A general stretch for the back of the lower leg.',
    categories: ['heel'],
    relevantTo: ['heel-lift'],
    safety: ['Stretch gently and do not bounce.', GENERAL_SAFETY],
    review: UNREVIEWED,
  },
  {
    id: 'clamshell',
    name: 'Side-lying clamshells',
    targetMovement: 'Control of the outside of the hip',
    instructions: [
      'Lie on your side with knees bent and feet together.',
      'Keep your feet touching and lift the top knee without rolling your hips back.',
      'Lower slowly. Do 2 sets of 12 per side.',
    ],
    how: 'Lie on your side with knees bent and feet together. Lift the top knee without rolling the hips back. 2 sets of 12 per side.',
    purpose: 'Practises using the muscles on the outside of the hip, which help guide the knee to stay over the foot.',
    why: 'Practises control of the muscles on the outside of the hip that help keep the knee over the foot.',
    categories: ['knee-alignment', 'left-right'],
    relevantTo: ['knee-inward-left', 'knee-inward-right', 'knee-inward-uneven'],
    safety: ['Keep the movement small and slow.', GENERAL_SAFETY],
    review: UNREVIEWED,
  },
  {
    id: 'glute-bridge',
    name: 'Glute bridge',
    targetMovement: 'Hip extension, both sides together',
    instructions: [
      'Lie on your back with knees bent and feet hip-width apart.',
      'Push through your heels to lift your hips until your body forms a straight line from shoulders to knees.',
      'Pause, then lower slowly. Do 2 sets of 10.',
    ],
    how: 'Lie on your back, knees bent, feet hip-width apart. Push through the heels to lift the hips, pause, lower slowly. 2 sets of 10.',
    purpose: 'A simple hip exercise that also lets you notice whether both sides are working evenly.',
    why: 'A simple hip-strength drill that also lets you check that both sides work evenly.',
    categories: ['knee-alignment', 'left-right'],
    relevantTo: ['knee-inward-left', 'knee-inward-right', 'hip-uneven'],
    safety: ['Do not arch your lower back at the top.', GENERAL_SAFETY],
    review: UNREVIEWED,
  },
  {
    id: 'split-squat',
    name: 'Supported split squat',
    targetMovement: 'One leg at a time',
    instructions: [
      'Stand with one foot forward and one back, holding a wall or chair for balance.',
      'Lower the back knee toward the floor, keeping the front knee over the front foot.',
      'Rise again. Do 2 sets of 8 per side.',
    ],
    how: 'One foot forward, one back, hand on a wall or chair. Lower the back knee toward the floor and rise. 2 sets of 8 per side.',
    purpose: 'Trains each leg on its own, so you can practise each side separately when the two sides move differently.',
    why: 'Trains each leg on its own, which helps when the two sides move differently.',
    categories: ['left-right', 'knee-alignment'],
    relevantTo: ['knee-inward-uneven', 'knee-angle-uneven', 'hip-uneven'],
    safety: ['Hold a support for balance.', 'Only go as low as is comfortable.', GENERAL_SAFETY],
    review: UNREVIEWED,
  },
  {
    id: 'wall-squat',
    name: 'Wall-facing squat',
    targetMovement: 'Upright torso during the squat',
    instructions: [
      'Stand facing a wall, toes about 30 cm away.',
      'Squat as deep as you comfortably can without touching the wall.',
      'Stand back up. Move closer to the wall over time only if it stays comfortable. Do 2 sets of 6.',
    ],
    how: 'Stand facing a wall, toes about 30 cm away. Squat as deep as you can without touching the wall. 2 sets of 6.',
    purpose: 'The wall in front encourages you to keep your chest more upright during the squat.',
    why: 'Encourages an upright torso during the squat.',
    categories: ['trunk-lean'],
    relevantTo: ['trunk-lean'],
    safety: ['Start further from the wall; it is normal not to reach full depth.', GENERAL_SAFETY],
    review: UNREVIEWED,
  },
  {
    id: 'tempo-squat',
    name: 'Slow tempo bodyweight squat',
    targetMovement: 'Whole squat, slowly',
    instructions: [
      'Take 3 seconds to lower yourself.',
      'Pause for 1 second at the bottom.',
      'Stand up at a normal speed, watching that your knees stay over your feet. Do 2 sets of 6.',
    ],
    how: 'Take 3 seconds to lower, pause 1 second, and stand up normally. 2 sets of 6, watching your knees stay over your feet.',
    purpose: 'Slowing down makes it easier to feel and control the whole movement.',
    why: 'Slowing down makes it easier to feel and control the movement.',
    categories: ['knee-alignment', 'depth', 'trunk-lean', 'left-right'],
    relevantTo: [],
    safety: ['Only go as low as is comfortable.', GENERAL_SAFETY],
    review: UNREVIEWED,
  },
]

/**
 * Curated order of exercises per observation: the most specific first. The feedback
 * engine suggests up to two per observed pattern. Every id here must also list the
 * observation in its relevantTo (checked by a test).
 */
export const EXERCISES_FOR_OBSERVATION: Record<ObservationId, string[]> = {
  'knee-inward-left': ['clamshell', 'glute-bridge'],
  'knee-inward-right': ['clamshell', 'glute-bridge'],
  'knee-inward-uneven': ['split-squat', 'clamshell'],
  'knee-angle-uneven': ['split-squat'],
  'hip-uneven': ['split-squat', 'glute-bridge'],
  'depth-above-parallel': ['box-squat', 'knee-to-wall'],
  'trunk-lean': ['wall-squat', 'box-squat'],
  'heel-lift': ['knee-to-wall', 'calf-stretch'],
}

export function getExercise(id: string): Exercise | undefined {
  return EXERCISE_LIBRARY.find((e) => e.id === id)
}

/** Picks up to `max` exercises, those relevant to the most frequent observations first. */
export function suggestExercises(observedCounts: Partial<Record<ObservationId, number>>, max = 4): Exercise[] {
  const scored = EXERCISE_LIBRARY.map((e) => ({
    e,
    score: e.relevantTo.reduce((s, id) => s + (observedCounts[id] ?? 0), 0),
  }))
  const relevant = scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score).map((x) => x.e)
  const general = EXERCISE_LIBRARY.find((e) => e.id === 'tempo-squat')!
  const picked = relevant.slice(0, max)
  if (picked.length < max && !picked.includes(general)) picked.push(general)
  return picked
}
