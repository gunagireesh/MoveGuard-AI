/**
 * The exercise catalogue shown in the Library. One source for the app and for the database seed
 * (`npm run db:seed-sql` writes supabase/migrations/20261215000300_exercise_library_seed.sql from this file).
 *
 * General educational guidance. NOT reviewed by a qualified professional: no entry may be marked
 * as reviewed here without a real, recorded review.
 * No photos or videos are included, because the project has no licensed media yet. The app shows a labelled placeholder.
 */
export type Category = 'upper_body' | 'lower_body' | 'core' | 'full_body' | 'flexibility' | 'yoga' | 'cardio' | 'rehab_guidance'
export type Difficulty = 'easy' | 'medium' | 'hard'

export const CATEGORIES: Category[] = ['lower_body', 'upper_body', 'core', 'full_body', 'flexibility', 'yoga', 'cardio', 'rehab_guidance']

export interface CatalogueItem {
  id: string
  name: string
  category: Category
  difficulty: Difficulty
  target: string
  equipment: string
  instructions: string[]
  mistakes: string[]
  safety: string[]
  /** Set when a camera analyzer exists. `exercise` is the analyzer id and `pose` the yoga pose. */
  tracker?: { exercise: string; pose?: string }
}

const STOP = 'Stop if you feel pain, dizziness or unusual discomfort.'
const SPACE = 'Clear the floor around you before you start.'

export const CATALOGUE: CatalogueItem[] = [
  {
    id: 'squat', name: 'Bodyweight squat', category: 'lower_body', difficulty: 'easy', target: 'Thighs and hips', equipment: 'None',
    instructions: ['Stand with feet about shoulder-width apart.', 'Sit back and down, keeping your knees in line with your feet.', 'Press through your whole foot to stand up.'],
    mistakes: ['Letting the knees move inward.', 'Lifting the heels.', 'Dropping down quickly.'],
    safety: ['Only go as low as is comfortable.', STOP], tracker: { exercise: 'squat' },
  },
  {
    id: 'push-up', name: 'Push-up', category: 'upper_body', difficulty: 'medium', target: 'Chest, shoulders and arms', equipment: 'None',
    instructions: ['Place your hands under your shoulders and straighten your legs behind you.', 'Lower your chest, keeping head, hips and heels in one line.', 'Push the floor away until your arms are straight.'],
    mistakes: ['Letting the hips sag.', 'Only bending the arms a little.', 'Hands too far in front of the shoulders.'],
    safety: ['Use a wall or a sturdy table for an easier version.', STOP], tracker: { exercise: 'push-up' },
  },
  {
    id: 'lunge', name: 'Forward lunge', category: 'lower_body', difficulty: 'medium', target: 'Thighs and hips, one side at a time', equipment: 'None',
    instructions: ['Stand tall, then step one foot forward.', 'Lower until both knees are bent, keeping your chest up.', 'Push back to standing and repeat on the other side.'],
    mistakes: ['Leaning the chest far forward.', 'Taking a very short step.', 'Pushing off in a rush and losing balance.'],
    safety: ['Stand near a wall if your balance is uncertain.', STOP], tracker: { exercise: 'lunge' },
  },
  {
    id: 'plank', name: 'Plank', category: 'core', difficulty: 'medium', target: 'Trunk', equipment: 'Mat (optional)',
    instructions: ['Place your forearms or hands under your shoulders.', 'Straighten your legs and lift your hips in line with your shoulders and heels.', 'Hold and keep breathing.'],
    mistakes: ['Hips sagging.', 'Hips lifted high.', 'Holding your breath.'],
    safety: ['Rest on your knees for an easier version.', STOP], tracker: { exercise: 'plank' },
  },
  {
    id: 'deadlift', name: 'Deadlift (hip hinge)', category: 'full_body', difficulty: 'hard', target: 'Back of the legs, hips and back', equipment: 'None, or light weights',
    instructions: ['Stand tall with a soft bend in your knees.', 'Push your hips back and let your chest lower, keeping your back long.', 'Drive your hips forward to stand tall.'],
    mistakes: ['Turning it into a squat.', 'Leaning backward at the top.', 'Letting the weight move away from the legs.'],
    safety: ['Learn the movement without weight first.', 'The camera cannot see whether your back is rounded. Ask a coach to check before adding weight.', STOP], tracker: { exercise: 'deadlift' },
  },
  {
    id: 'running', name: 'Running', category: 'cardio', difficulty: 'medium', target: 'Heart, lungs and legs', equipment: 'Running shoes',
    instructions: ['Start with a few minutes of easy walking.', 'Run at a pace where you can still talk.', 'Slow to a walk for a few minutes at the end.'],
    mistakes: ['Starting too fast.', 'Skipping the easy start and finish.'],
    safety: ['Choose a safe, well-lit route and keep your phone with you.', STOP], tracker: { exercise: 'running' },
  },
  {
    id: 'yoga-mountain', name: 'Mountain pose', category: 'yoga', difficulty: 'easy', target: 'Posture and balance', equipment: 'None',
    instructions: ['Stand with your feet under your hips.', 'Let your arms rest by your sides and stand tall.', 'Breathe slowly and hold.'],
    mistakes: ['Locking the knees hard.', 'Leaning to one side.'], safety: [STOP], tracker: { exercise: 'yoga', pose: 'mountain' },
  },
  {
    id: 'yoga-tree', name: 'Tree pose', category: 'yoga', difficulty: 'medium', target: 'Balance', equipment: 'Wall for support (optional)',
    instructions: ['Stand on one leg.', 'Place the other foot on your calf or inner thigh, not on the knee.', 'Find a point to look at and hold.'],
    mistakes: ['Pressing the foot against the knee.', 'Leaning to one side.'], safety: ['Stand near a wall.', STOP], tracker: { exercise: 'yoga', pose: 'tree' },
  },
  {
    id: 'yoga-warrior-2', name: 'Warrior II', category: 'yoga', difficulty: 'medium', target: 'Legs, hips and shoulders', equipment: 'Mat (optional)',
    instructions: ['Step your feet wide and turn one foot out.', 'Bend that knee and keep the other leg straight.', 'Lift your arms to shoulder height and hold.'],
    mistakes: ['Front knee moving inward.', 'Arms dropping.'], safety: ['Use a smaller step if your hips feel tight.', STOP], tracker: { exercise: 'yoga', pose: 'warrior2' },
  },
  {
    id: 'yoga-chair', name: 'Chair pose', category: 'yoga', difficulty: 'medium', target: 'Thighs and hips', equipment: 'None',
    instructions: ['Stand side-on to the camera with your feet together or hip-width apart.', 'Bend your knees and sit back as if into a chair.', 'Keep your chest lifted and hold.'],
    mistakes: ['Lifting the heels.', 'Folding far forward.'], safety: ['Stay higher if your knees are uncomfortable.', STOP], tracker: { exercise: 'yoga', pose: 'chair' },
  },
  {
    id: 'yoga-downward-dog', name: 'Downward-facing dog', category: 'yoga', difficulty: 'medium', target: 'Shoulders and back of the legs', equipment: 'Mat',
    instructions: ['Start on your hands and knees, side-on to the camera.', 'Lift your hips up and back.', 'Press through your hands and hold. Your knees can stay a little bent.'],
    mistakes: ['Hands sliding forward.', 'Weight only in the shoulders.'], safety: ['Come down to your knees if you feel light-headed.', STOP], tracker: { exercise: 'yoga', pose: 'downdog' },
  },
  {
    id: 'box-squat', name: 'Squat to a chair', category: 'lower_body', difficulty: 'easy', target: 'Thighs and hips', equipment: 'Sturdy chair',
    instructions: ['Stand in front of a chair that cannot slide.', 'Sit back slowly until you lightly touch the seat.', 'Stand up with your knees in line with your feet.'],
    mistakes: ['Dropping onto the seat.'], safety: ['Put the chair against a wall.', STOP],
  },
  {
    id: 'tempo-squat', name: 'Slow squat', category: 'lower_body', difficulty: 'medium', target: 'Thighs and hips', equipment: 'None',
    instructions: ['Take 3 seconds to lower.', 'Pause for 1 second.', 'Stand up at a normal speed.'],
    mistakes: ['Speeding up as you get tired.'], safety: ['Only go as low as is comfortable.', STOP],
  },
  {
    id: 'wall-squat', name: 'Wall-facing squat', category: 'lower_body', difficulty: 'medium', target: 'Upright squat control', equipment: 'Wall',
    instructions: ['Face a wall with your toes about 30 cm away.', 'Squat as low as you can without touching the wall.', 'Stand up slowly.'],
    mistakes: ['Standing too close at first.'], safety: ['Start further from the wall.', STOP],
  },
  {
    id: 'split-squat', name: 'Supported split squat', category: 'lower_body', difficulty: 'medium', target: 'One leg at a time', equipment: 'Wall or chair',
    instructions: ['Stand with one foot forward and one back, holding a support.', 'Lower the back knee toward the floor.', 'Rise again. Change sides after your set.'],
    mistakes: ['Pushing mostly with the back leg.'], safety: ['Hold a support for balance.', STOP],
  },
  {
    id: 'calf-raise', name: 'Calf raise', category: 'lower_body', difficulty: 'easy', target: 'Lower legs', equipment: 'Wall or chair',
    instructions: ['Stand tall and hold a support.', 'Rise onto your toes.', 'Lower slowly.'],
    mistakes: ['Bouncing.'], safety: [STOP],
  },
  {
    id: 'wall-push-up', name: 'Wall push-up', category: 'upper_body', difficulty: 'easy', target: 'Chest, shoulders and arms', equipment: 'Wall',
    instructions: ['Place your hands on a wall at shoulder height and step back.', 'Bend your arms and bring your chest toward the wall.', 'Push back to the start.'],
    mistakes: ['Bending at the hips.'], safety: ['Wear shoes that do not slip.', STOP],
  },
  {
    id: 'shoulder-circles', name: 'Shoulder circles', category: 'upper_body', difficulty: 'easy', target: 'Shoulders', equipment: 'None',
    instructions: ['Sit or stand tall.', 'Roll your shoulders up, back and down.', 'Do 10 slow circles, then change direction.'],
    mistakes: ['Moving quickly.'], safety: [STOP],
  },
  {
    id: 'dead-bug', name: 'Dead bug', category: 'core', difficulty: 'medium', target: 'Trunk control', equipment: 'Mat (optional)',
    instructions: ['Lie on your back with arms up and knees bent over your hips.', 'Lower one arm and the opposite leg slowly.', 'Return and change sides.'],
    mistakes: ['Arching the lower back.'], safety: ['Make the movement smaller if it is hard to control.', STOP],
  },
  {
    id: 'glute-bridge', name: 'Glute bridge', category: 'core', difficulty: 'easy', target: 'Hips', equipment: 'Mat (optional)',
    instructions: ['Lie on your back with your knees bent.', 'Press through your heels and lift your hips.', 'Pause, then lower slowly.'],
    mistakes: ['Arching the lower back at the top.'], safety: [STOP],
  },
  {
    id: 'march-in-place', name: 'March in place', category: 'cardio', difficulty: 'easy', target: 'Heart, lungs and legs', equipment: 'None',
    instructions: ['Stand tall.', 'Lift one knee, then the other, at a steady pace.', 'Swing your arms naturally.'],
    mistakes: ['Holding your breath.'], safety: ['Hold a chair for balance if needed.', STOP],
  },
  {
    id: 'step-up', name: 'Step-up', category: 'cardio', difficulty: 'medium', target: 'Legs, heart and lungs', equipment: 'Low, stable step',
    instructions: ['Place your whole foot on the step.', 'Press up until you stand on the step.', 'Step down slowly and repeat on the other side.'],
    mistakes: ['Pushing off the lower foot.'], safety: ['Use a low step near a handrail.', STOP],
  },
  {
    id: 'bird-dog', name: 'Bird dog', category: 'full_body', difficulty: 'easy', target: 'Trunk, hips and shoulders', equipment: 'Mat',
    instructions: ['Start on your hands and knees.', 'Reach one arm forward and the opposite leg back.', 'Hold for a breath and change sides.'],
    mistakes: ['Twisting the hips.'], safety: [STOP],
  },
  {
    id: 'calf-stretch', name: 'Standing calf stretch', category: 'flexibility', difficulty: 'easy', target: 'Lower legs', equipment: 'Wall',
    instructions: ['Put your hands on a wall and step one leg back.', 'Keep the back heel down and the back knee straight.', 'Hold 30 seconds and change sides.'],
    mistakes: ['Bouncing.'], safety: ['Stretch gently.', STOP],
  },
  {
    id: 'knee-to-wall', name: 'Knee-to-wall ankle stretch', category: 'flexibility', difficulty: 'easy', target: 'Ankles', equipment: 'Wall',
    instructions: ['Half-kneel facing a wall with your front foot a hand’s width away.', 'Keep the heel down and move the knee toward the wall.', 'Do 10 on each side.'],
    mistakes: ['Lifting the heel.'], safety: ['Use a cushion under the back knee.', STOP],
  },
  {
    id: 'hamstring-stretch', name: 'Seated hamstring stretch', category: 'flexibility', difficulty: 'easy', target: 'Back of the thighs', equipment: 'Chair',
    instructions: ['Sit on the edge of a chair with one leg straight and the heel down.', 'Lean forward from your hips until you feel a mild stretch.', 'Hold 30 seconds and change sides.'],
    mistakes: ['Pulling hard on the leg.'], safety: ['Keep the stretch mild.', STOP],
  },
  {
    id: 'clamshell', name: 'Side-lying clamshell', category: 'rehab_guidance', difficulty: 'easy', target: 'Outside of the hips', equipment: 'Mat (optional)',
    instructions: ['Lie on your side with knees bent and feet together.', 'Lift the top knee without rolling your hips back.', 'Lower slowly.'],
    mistakes: ['Rolling the hips back.'], safety: ['If you are recovering from an injury or surgery, ask your physiotherapist first.', STOP],
  },
  {
    id: 'heel-slide', name: 'Heel slide', category: 'rehab_guidance', difficulty: 'easy', target: 'Knee bending', equipment: 'Mat or bed',
    instructions: ['Lie on your back with your legs straight.', 'Slide one heel toward you, bending the knee.', 'Slide it back slowly.'],
    mistakes: ['Forcing the bend.'], safety: ['If you are recovering from an injury or surgery, ask your physiotherapist first.', STOP],
  },
  {
    id: 'sit-to-stand', name: 'Sit to stand', category: 'rehab_guidance', difficulty: 'easy', target: 'Everyday leg strength', equipment: 'Sturdy chair',
    instructions: ['Sit near the front of a sturdy chair with your feet under your knees.', 'Lean forward and stand up.', 'Sit down slowly.'],
    mistakes: ['Dropping into the seat.'], safety: [SPACE, 'Put the chair against a wall and use your hands if you need to.', 'If you are recovering from an injury or surgery, ask your physiotherapist first.', STOP],
  },
]

export const findItem = (id: string) => CATALOGUE.find((c) => c.id === id)

/** Catalogue entry for a tracked exercise (and pose), used for names and categories in history. */
export function itemFor(exercise: string, pose?: string | null): CatalogueItem | undefined {
  return CATALOGUE.find((c) => c.tracker?.exercise === exercise && (!pose || c.tracker.pose === pose)) ?? findItem(exercise)
}

/** Simple, fixed ideas per goal. Suggestions only: not reviewed, and never based on age or weight. */
export const IDEAS_BY_GOAL: Record<string, string[]> = {
  general_fitness: ['squat', 'wall-push-up', 'march-in-place', 'glute-bridge'],
  strength: ['squat', 'push-up', 'lunge', 'plank'],
  mobility: ['calf-stretch', 'knee-to-wall', 'hamstring-stretch', 'shoulder-circles'],
  weight_management: ['march-in-place', 'squat', 'step-up', 'wall-push-up'],
  endurance: ['running', 'march-in-place', 'step-up', 'plank'],
}
