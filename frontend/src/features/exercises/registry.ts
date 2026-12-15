import { DeadliftModule } from './deadlift'
import { plankModule, yogaModule } from './holds'
import { LungeModule } from './lunge'
import { PushUpModule } from './pushup'
import { RunningModule } from './running'
import { SquatModule } from './squat'
import type { ExerciseDef, ExerciseId } from './types'

/** All camera exercises. docs/EXERCISE_TRACKING_MATRIX.md describes the same facts. */
export const EXERCISES: Record<ExerciseId, ExerciseDef> = {
  squat: {
    id: 'squat', mode: 'reps', views: ['side', 'front'], fallCheck: true, landmarks: 'Head, shoulders, hips, knees, ankles and heels',
    measures: ['Side view: depth, knee and hip angles, trunk lean and heel lift.', 'Front view: knees moving inward and left/right differences.'],
    limits: ['Front view cannot measure depth. Side view cannot compare left and right.'],
    create: (v, t) => new SquatModule(v, t),
  },
  'push-up': {
    id: 'push-up', mode: 'reps', views: ['side'], fallCheck: false, landmarks: 'Near shoulder, elbow, wrist, hip and knee',
    measures: ['Elbow angle, body line (hips sagging or lifted) and hand position, on the side nearest the camera.'],
    limits: ['Elbow flare, neck position and the far arm are not measured.', 'Place the camera low, side-on, with your whole body in view.'],
    create: () => new PushUpModule(),
  },
  lunge: {
    id: 'lunge', mode: 'reps', views: ['side'], fallCheck: true, landmarks: 'Both shoulders, hips, knees and ankles',
    measures: ['Front knee angle, step length, trunk lean and reps for each leg.'],
    limits: ['The far leg can be hidden, and then nothing is counted.', 'Knees moving inward need a front view and are not measured here.'],
    create: () => new LungeModule(),
  },
  plank: {
    id: 'plank', mode: 'hold', views: ['side'], fallCheck: false, landmarks: 'Near shoulder, elbow, hip and knee',
    measures: ['Hold time, body line (hips sagging or lifted) and steadiness.'],
    limits: ['Muscle effort, breathing and shoulder-blade position cannot be seen.'],
    create: () => plankModule(),
  },
  deadlift: {
    id: 'deadlift', mode: 'reps', views: ['side'], fallCheck: false, landmarks: 'Near shoulder, hip, knee and ankle',
    measures: ['Hip angle, knee bend, trunk lean and leaning back at the top.'],
    limits: ['A ROUNDED BACK CANNOT BE SEEN. The camera has no points along the spine, so no warning does not mean your back is straight.', 'The weight and its path are not tracked.'],
    create: () => new DeadliftModule(),
  },
  yoga: {
    id: 'yoga', mode: 'hold', views: ['front', 'side'], fallCheck: false, landmarks: 'Both sides for Mountain, Tree and Warrior 2. The near side for Chair and Downward dog',
    measures: ['Hold time and simple alignment for the one pose you choose.'],
    limits: ['Only these five poses. The app checks the pose you chose and does not recognise poses by itself.', 'Twists, breathing and muscle effort cannot be seen.'],
    create: (_v, _t, pose) => yogaModule(pose ?? 'mountain'),
  },
  running: {
    id: 'running', mode: 'time', views: ['side', 'front'], fallCheck: true, landmarks: 'Both shoulders, hips, knees and ankles',
    measures: ['Time. Cadence (steps per minute) only when tracking is steady. Trunk lean in side view.'],
    limits: ['Only on a treadmill or on the spot, in front of a fixed camera.', 'Distance and pace are never estimated. You can type the distance afterwards.'],
    create: (v) => new RunningModule(v),
  },
}
export const getExercise = (id: string): ExerciseDef | null => (Object.hasOwn(EXERCISES, id) ? EXERCISES[id as ExerciseId] : null)
