# Movement analysis

Squat formulas: [SQUAT_ANALYSIS.md](SQUAT_ANALYSIS.md) and [FEEDBACK_ENGINE.md](FEEDBACK_ENGINE.md), both unchanged. This page covers what was added.

## Shared steps

1. MediaPipe gives 33 body points per frame. Points that are not clearly visible are not used.
2. Angles are measured in the picture (2D) and smoothed briefly.
3. A repetition counts only after a full cycle: top, down past the limit, back to the top. Two limits (start and top) stop double counting.
4. A movement interrupted by lost tracking is not counted, and the app says so.
5. A correction appears only after it lasted a moment, and counts as an observation only when seen in enough repetitions.

## Limits (degrees unless noted)

| Exercise | Top | Counts below | Other |
|---|---|---|---|
| Push-up (elbow) | 150 | 110 | Body line off by 20; hands ahead of shoulders by 0.35 trunk lengths |
| Lunge (front knee) | 160 | 115 | Step long enough (0.35); lean 30; sway 25; left/right difference 15 |
| Deadlift (hip) | 160 | 120 | Trunk lean at least 35; knee under 110 means "more like a squat"; leaning back 12 |
| Plank | | | Body line off by 15; over 40 stops the timer |
| Running | | | Cadence needs 12 frames per second, 70 % tracking, 20 regular steps; lean 20 |

Values live at the top of each file in `frontend/src/features/exercises/`, with the yoga rules in `holds.ts`.

## Movement consistency (0 to 100)

It answers one question: how alike were your movements? It is **not a medical score**.

| | Tracking | Depth alike | Tempo alike | Without a correction | Left/right alike | Steadiness |
|---|---|---|---|---|---|---|
| Reps | 25 % | 25 % | 20 % | 25 % | 5 % | |
| Holds | 30 % | | | 40 % | | 30 % |

Parts that could not be measured are left out and the rest is scaled up. The app shows **Insufficient data**, with the reason, when there are fewer than 3 reps, the body was tracked less than 60 % of the time, or a hold was under 10 seconds. Running and written-down workouts never get a score.

## Adding an exercise

Write a module that implements `Analyzer` (`types.ts`), add it to `registry.ts` with its honest limits, add its texts in four languages, and add tests for a good rep, a shallow one, lost tracking and the wrong view.
