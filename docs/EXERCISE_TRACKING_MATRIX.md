# Exercise tracking matrix

All exercises use MediaPipe Pose Landmarker (lite) with one camera. Same facts as `frontend/src/features/exercises/registry.ts`.

| Exercise | Camera | Counts | Can observe | Cannot see |
|---|---|---|---|---|
| Squat | Side or front | Reps | Side: depth, knee and hip angles, trunk lean, heel lift. Front: knees moving inward, left/right differences | Front cannot measure depth. Side cannot compare legs |
| Push-up | Side, low | Reps | Elbow angle, hips sagging or lifted, hands too far forward | Elbow flare, neck, far arm |
| Lunge (forward, reverse) | Side | Reps per leg | Front knee angle, step length, trunk lean and sway, knee past toes | Knees moving inward. Nothing is counted while the far leg is hidden |
| Plank | Side | Hold time | Body line, steadiness | Muscle effort, breathing, shoulder blades |
| Deadlift | Side | Reps | Hip angle, knee bend, trunk lean, leaning back at the top | **A rounded back.** The weight and its path |
| Yoga: Mountain, Tree, Warrior 2 | Front | Hold time | Simple alignment for the chosen pose | Twists, breathing, effort. Other poses |
| Yoga: Chair, Downward dog | Side | Hold time | Simple alignment for the chosen pose | As above |
| Running on the spot or treadmill | Side or front | Time | Cadence, when the picture is fast and steps are regular. Trunk lean from the side | Distance and pace are never estimated |

Everything else in the library (30 items in total) is written down by hand under **Workout > Write down a workout**. Those entries are marked "Written down" everywhere, with no movement score.

## How well is this tested?

| | Squat | Other six |
|---|---|---|
| Automated tests with computed poses | Yes | Yes |
| Public squat videos (Phase 4) | Yes | No |
| Real person in front of a camera | Earlier phases, by the owner | **Not yet** |
| Measured accuracy against a professional | No | No |

The limits are fixed rules chosen from general technique advice. They have not been validated in a study. Count ten repetitions yourself for each exercise before relying on it.
