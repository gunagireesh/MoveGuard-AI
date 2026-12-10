# Feedback engine (Phase 6A)

Status: built 2026-12-10, waiting for the owner's review. Engine version 1.0.0.

The feedback engine turns the Phase 3 squat measurements into explainable movement feedback. It is fixed rules only. It does not use the experimental Phase 5 model, and it does not use any language model.

Code: `frontend/src/features/feedback/feedbackEngine.ts` (pure TypeScript, no React). Tests: `frontend/src/features/feedback/__tests__/`.

## Data flow

```
MediaPipe landmarks (live camera)
  → SquatAnalyzer (Phase 3): reps, per-rep metrics, per-rep observations, tracking stats
  → SessionSummary
  → buildFeedback(summary): FeedbackReport      ← this engine
  → SessionSummaryCard (Camera page and Results page)
```

The engine reads only `SessionSummary`: the per-rep `RepRecord`s (metrics, observations, frame counts, visibility), the session tracking share and the camera view. It never sees landmarks directly and never sees the model output.

## Reliability gate (no feedback from unreliable measurements)

All values are in `RELIABILITY` in the engine file.

| Rule | Value | Effect |
|---|---|---|
| A rep is reliable when this share of its frames had complete tracking | ≥ 0.8 | Otherwise the rep is left out of all feedback |
| …and the mean MediaPipe visibility of the 13 key landmarks was | ≥ 0.5 | Same (0.5 is the app's existing visibility threshold) |
| Reliable reps needed for any movement feedback | ≥ 2 | Fewer: no findings, no exercises, only tracking advice |
| Session tracked share below which every finding gets an uncertainty note | < 0.8 | Finding kept, marked less certain |
| A pattern is "observed" (consistent) when seen in | ≥ 50% of reliable reps and ≥ 2 reps | Otherwise "occasional": shown with an uncertainty note, no exercises |
| A median within this fraction of its reference is "borderline" | 10% | Uncertainty note: small tracking errors could change the result |
| Side view: heel feedback needs clear heel/toe points in | ≥ 50% of reliable reps | Otherwise heel is "not measurable" |

## The six categories

| Category | Observations (Phase 3 rules) | Measurement shown | View |
|---|---|---|---|
| Knee alignment | `knee-inward-left`, `knee-inward-right` | Largest inward knee movement vs standing, hip widths (reference 0.15) | Front only |
| Squat depth | `depth-above-parallel` | Smallest knee angle (reference: above 100° and hips above knees = above parallel) | Side only |
| Trunk lean | `trunk-lean` | Largest trunk lean from vertical (reference 45°) | Side only |
| Left-right differences | `knee-inward-uneven`, `knee-angle-uneven`, `hip-uneven` | Inward difference (0.12 hip widths), knee angle difference (12°, 2D), hip level difference (0.05 leg length) | Front only |
| Heel movement | `heel-lift` | Heel rise vs standing while toes stay still (0.03 leg length) | Side only, and only when heel/toe points are clear |
| Tracking quality | (session stats) | Share of session tracked, reliable reps, uncounted squats | Both |

The thresholds are unchanged from Phase 3 (`OBSERVATION_THRESHOLDS` in `observations.ts`). They are starting values checked only on synthetic poses, not validated on labelled real squats.

Each category ends in one state: `deviation` (stood out), `occasional`, `within-reference`, `not-in-this-view` (with the reason and which view to use), `not-measurable`, `insufficient-data`, or for tracking `tracking-ok` / `tracking-issues`. Measured categories always show their median values, even when nothing stood out, so a "good" result still shows its numbers.

## What every finding contains

- `title` and a plain-language `explanation` (fixed templates in `OBSERVATION_DEFS`).
- `measurement`: the label of the measurement that triggered it, its median value over the reps where it was seen, the range, and the reference value it was compared with.
- `repsSeen` of `repsChecked` reliable reps, and `status` (`observed` or `occasional`).
- `uncertainty`: why it may be wrong (occasional, borderline, low tracking, reps left out, near side only, 2D estimate, level camera assumed, heel points hard to track).
- `exerciseIds`: only for observed findings.

## Exercise selection

`EXERCISES_FOR_OBSERVATION` in `exerciseLibrary.ts` is a curated, ordered list per observation (most specific first). The engine takes up to 2 per observed finding, merges duplicates, and stops at 4 in total. Each suggestion carries its reasons (which finding, in how many reps, the measured value) plus the exercise's stated purpose. No exercises are suggested for occasional findings, for good movement, or when feedback cannot be given. See `docs/EXERCISE_LIBRARY.md`.

## Wording rules

Movement descriptions only. No diagnosis, no injury-risk statements, no "prevents injury" claims, no clinical terms such as "valgus". Partial depth and forward lean are presented as descriptions, not errors. A test scans the whole report for banned phrases.

## Separation from the ML model

The results screen has three labelled layers: **Measured** (camera numbers), **Rule-based feedback** (this engine) and **Experimental ML** (the Phase 5 baseline, unchanged, shown for comparison only). The engine does not read `summary.model`.

## Results storage

The last finished session is kept in `sessionStorage` (`features/session/lastSession.ts`) so the Results page can show it. It stays in that browser tab only and is deleted when the tab closes. Nothing leaves the device. A session history remains a later phase.

## Known limitations

- Thresholds are Phase 3 starting values; they have not been validated against verified rep labels (Phase 5B calibration is postponed).
- One 2D camera; front-view knee angles are 2D image angles.
- In the real-app checks, results for values near a threshold changed between runs of the same video, because a different set of reps is captured each time. The occasional and borderline notes exist for this reason.
