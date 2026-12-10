import type { ObservationId } from './observations'

/**
 * Curated, general bodyweight exercises. They are common, low-risk drills,
 * offered as ideas to practise, not as treatment. Each one lists which
 * observations it is relevant to.
 */
export interface Exercise {
  id: string
  name: string
  how: string
  why: string
  relevantTo: ObservationId[]
}

export const EXERCISE_LIBRARY: Exercise[] = [
  {
    id: 'box-squat',
    name: 'Squat to a chair or box',
    how: 'Stand in front of a sturdy chair, sit back until you lightly touch it, then stand up. 2 sets of 8, slow and controlled.',
    why: 'Gives a consistent target depth and helps practise a controlled descent.',
    relevantTo: ['depth-above-parallel', 'trunk-lean', 'knee-inward-left', 'knee-inward-right'],
  },
  {
    id: 'knee-to-wall',
    name: 'Knee-to-wall ankle mobility',
    how: 'Face a wall in a half-kneeling position, front foot a hand’s width away. Push the knee toward the wall with the heel down. 10 per side.',
    why: 'Ankle mobility is often linked to squat depth, heel lift and forward lean.',
    relevantTo: ['heel-lift', 'depth-above-parallel', 'trunk-lean'],
  },
  {
    id: 'calf-stretch',
    name: 'Standing calf stretch',
    how: 'Hands on a wall, one leg back with the heel on the floor and knee straight. Hold 30 seconds per side, then repeat with the knee slightly bent.',
    why: 'A general stretch for the back of the lower leg.',
    relevantTo: ['heel-lift'],
  },
  {
    id: 'clamshell',
    name: 'Side-lying clamshells',
    how: 'Lie on your side with knees bent and feet together. Lift the top knee without rolling the hips back. 2 sets of 12 per side.',
    why: 'Practises control of the muscles on the outside of the hip that help keep the knee over the foot.',
    relevantTo: ['knee-inward-left', 'knee-inward-right', 'knee-inward-uneven'],
  },
  {
    id: 'glute-bridge',
    name: 'Glute bridge',
    how: 'Lie on your back, knees bent, feet hip-width apart. Push through the heels to lift the hips, pause, lower slowly. 2 sets of 10.',
    why: 'A simple hip-strength drill that also lets you check that both sides work evenly.',
    relevantTo: ['knee-inward-left', 'knee-inward-right', 'hip-uneven'],
  },
  {
    id: 'split-squat',
    name: 'Supported split squat',
    how: 'One foot forward, one back, hand on a wall or chair. Lower the back knee toward the floor and rise. 2 sets of 8 per side.',
    why: 'Trains each leg on its own, which helps when the two sides move differently.',
    relevantTo: ['knee-inward-uneven', 'knee-angle-uneven', 'hip-uneven'],
  },
  {
    id: 'wall-squat',
    name: 'Wall-facing squat',
    how: 'Stand facing a wall, toes about 30 cm away. Squat as deep as you can without touching the wall. 2 sets of 6.',
    why: 'Encourages an upright torso during the squat.',
    relevantTo: ['trunk-lean'],
  },
  {
    id: 'tempo-squat',
    name: 'Slow tempo bodyweight squat',
    how: 'Take 3 seconds to lower, pause 1 second, and stand up normally. 2 sets of 6, watching your knees stay over your feet.',
    why: 'Slowing down makes it easier to feel and control the movement.',
    relevantTo: [],
  },
]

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
