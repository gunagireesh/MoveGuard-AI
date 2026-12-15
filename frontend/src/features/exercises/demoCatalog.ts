import { YOGA_POSES, type ExerciseId } from './types'

/**
 * Demonstration catalogue: one entry per camera exercise. It is the single source for the preview screen.
 *
 * - `video.available` must stay false until a real, licensed clip is in `public/videos/exercises/`.
 *   Nothing is requested from the network while it is false, and the screen shows a missing-clip notice.
 * - `steps`, `mistakes` and `safety` are general beginner guidance in English. They have NOT been reviewed by a
 *   qualified professional, and they are not translated yet.
 * - `tracking` must match what the app really does: only squat has a live counter that has been checked on
 *   a real person's video set. The others have experimental camera modules that are not checked with real people.
 */

export type Difficulty = 'beginner' | 'intermediate'
export type TrackingStatus = 'live' | 'experimental'

export interface ExerciseDemo {
  id: ExerciseId
  difficulty: Difficulty
  target: string
  equipment: string
  steps: string[]
  mistakes: string[]
  safety: string
  tracking: TrackingStatus
  video: { file: string; available: boolean }
}

export const DEMO_DIR = '/videos/exercises/'

export const DEMOS: Record<ExerciseId, ExerciseDemo> = {
  squat: {
    id: 'squat', difficulty: 'beginner', tracking: 'live',
    target: 'Thighs, hips, glutes and core',
    equipment: 'None. A chair can be used for practice.',
    steps: ['Stand with feet about hip-width apart, toes turned slightly out.', 'Push the hips back and bend the knees, keeping the chest up, only as far as is comfortable.', 'Stand back up, pressing through the heels.'],
    mistakes: ['Knees caving inward.', 'Heels lifting off the floor.', 'Dropping quickly or bouncing at the bottom.'],
    safety: 'Stop if you feel sharp pain. Use a steady floor and keep clear space around you.',
    video: { file: 'squats.mp4', available: false },
  },
  'push-up': {
    id: 'push-up', difficulty: 'beginner', tracking: 'experimental',
    target: 'Chest, shoulders, triceps and core',
    equipment: 'None. Push against a wall or a raised surface to make it easier.',
    steps: ['Place hands a little wider than the shoulders, with the body in one straight line.', 'Lower the chest towards the floor, keeping the elbows angled back.', 'Press back up until the arms are straight.'],
    mistakes: ['Hips sagging or rising too high.', 'Head dropping forward.', 'Elbows flaring straight out to the sides.'],
    safety: 'Stop if you feel pain in the shoulders, wrists or chest. Start from a raised surface if needed.',
    video: { file: 'pushups.mp4', available: false },
  },
  lunge: {
    id: 'lunge', difficulty: 'beginner', tracking: 'experimental',
    target: 'Thighs, glutes, hips and balance',
    equipment: 'None. Hold a wall or chair for balance.',
    steps: ['Stand tall with feet hip-width apart.', 'Step one foot forward and lower until both knees are comfortably bent.', 'Push through the front heel to return. Then switch sides.'],
    mistakes: ['Front knee moving well past the toes.', 'Leaning the upper body too far forward.', 'Stepping too fast and losing balance.'],
    safety: 'Use a wall or chair for balance. Stop if the knee or hip hurts.',
    video: { file: 'lunges.mp4', available: false },
  },
  plank: {
    id: 'plank', difficulty: 'beginner', tracking: 'experimental',
    target: 'Core, shoulders, back and glutes',
    equipment: 'A mat, or a flat floor.',
    steps: ['Rest on the forearms, with the elbows under the shoulders.', 'Lift the body into one straight line from head to heels.', 'Hold while breathing steadily, for as long as your form stays good.'],
    mistakes: ['Hips sagging towards the floor.', 'Hips raised high into a V shape.', 'Holding the breath.'],
    safety: 'Stop if you feel pain in the lower back, neck or shoulders. Rest between holds.',
    video: { file: 'planks.mp4', available: false },
  },
  deadlift: {
    id: 'deadlift', difficulty: 'intermediate', tracking: 'experimental',
    target: 'Back of the legs, glutes, lower back and grip',
    equipment: 'Weights such as a bar or dumbbells. Start with no weight to learn the hip hinge.',
    steps: ['Stand with feet about hip-width apart and the weight close to the legs.', 'Push the hips back, keeping the back flat, and lower the weight along the legs.', 'Drive the hips forward to stand tall.'],
    mistakes: ['Rounding the back.', 'Bending mainly at the knees instead of hinging at the hips.', 'The weight drifting away from the body.'],
    safety: 'The camera cannot see a rounded back, so check your back yourself or with a trainer. Stop if you feel back pain. Do not lift heavy weight without guidance.',
    video: { file: 'deadlifts.mp4', available: false },
  },
  yoga: {
    id: 'yoga', difficulty: 'beginner', tracking: 'experimental',
    target: 'Balance, flexibility and posture',
    equipment: 'A mat. A wall helps with balance.',
    steps: ['Choose one pose, such as Mountain or Tree.', 'Keep a steady base and breathe slowly.', 'Hold for a comfortable time, then come out of the pose slowly.'],
    mistakes: ['Holding the breath.', 'Stretching further than is comfortable.', 'Locking the knees in standing poses.'],
    safety: 'Ease out of any pose that causes sharp pain. Use a wall or chair for support. Stop if you feel dizzy.',
    video: { file: 'yoga.mp4', available: false },
  },
  running: {
    id: 'running', difficulty: 'beginner', tracking: 'experimental',
    target: 'Legs, heart and lungs, and endurance',
    equipment: 'A treadmill or open space, and comfortable shoes.',
    steps: ['Warm up with a brisk walk.', 'Run at a pace where you can still speak in short sentences.', 'Finish with a walk to cool down.'],
    mistakes: ['Starting too fast.', 'Leaning too far forward or back.', 'Skipping the warm-up.'],
    safety: 'Stop if you feel chest pain, dizziness, or breathlessness that does not settle. The camera only counts time on a treadmill or on the spot.',
    video: { file: 'running.mp4', available: false },
  },
}

/** Where Start Workout goes: the existing session for this exercise, with a yoga pose only if it is a real one. */
export function sessionPath(id: ExerciseId, pose?: string | null): string {
  const valid = YOGA_POSES.find((p) => p === pose)
  return id === 'yoga' && valid ? `/workout/yoga?pose=${valid}` : `/workout/${id}`
}

/** The clip's URL, or null when the clip has not been supplied. Never a guess. */
export function videoUrl(demo: ExerciseDemo): string | null {
  return demo.video.available ? DEMO_DIR + demo.video.file : null
}
