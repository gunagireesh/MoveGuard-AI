# Exercise demonstration clips

Status: **no clips are supplied yet.** The preview screens show the written steps and a missing-clip notice.

Each file below must be a real, licensed demonstration of that exercise. Do not use a generic clip for several exercises,
and do not use the research squat videos in `data/` (they show study participants).

| File | Exercise | Notes |
|---|---|---|
| squats.mp4 | Squat | Show side view, good form |
| pushups.mp4 | Push-up | Side view |
| lunges.mp4 | Lunge | Side view |
| planks.mp4 | Plank | Side view |
| yoga.mp4 | Yoga | One pose, e.g. Mountain |
| running.mp4 | Running | Treadmill or on the spot |
| deadlifts.mp4 | Deadlift | Side view, light or no weight |

Requirements for each clip:
- 8 to 20 seconds, H.264 MP4, around 720 px high, under about 1.5 MB, no sound needed.
- A licence that allows use in this app (own footage, or a licence you have written permission for). Keep the licence
  and source in `docs/` or in your records, not in the app.

After adding a clip, check that the file is in this folder, then set `video.available` to `true` for that exercise in `src/features/exercises/demoCatalog.ts`.
If a file is missing or fails to load, the player shows a playback error and the written steps stay visible.
