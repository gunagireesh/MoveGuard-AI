# Exercise library (Phase 6A)

Version 1.0.0-draft. Code: `frontend/src/features/squat/exerciseLibrary.ts` (the single source; the app, the feedback engine and the Adaption drafts all read it).

**Status: general educational guidance only, not yet reviewed by a qualified professional.** No exercise is claimed to prevent, treat or fix injuries, and no study is cited, because none has been checked for this project. Every exercise has `review.status = "not-reviewed"` and `reviewer = null`. The app shows this notice with every suggestion.

## Fields per exercise

| Field | Meaning |
|---|---|
| `id`, `name` | Stable id and display name |
| `targetMovement` | Movement or body area practised |
| `instructions` | Simple steps (plus a one-line `how` for compact lists) |
| `purpose` | Intended purpose, plain language (`why` is the shorter Phase 3 line) |
| `categories` | Feedback categories it relates to |
| `relevantTo` | Observation ids it relates to |
| `safety` | Precautions shown with every suggestion |
| `review` | `basis` (where the text comes from), `status`, `reviewer`, `reviewedOn` |

## Exercises

| Exercise | Target movement | Categories | Suggested first for |
|---|---|---|---|
| Squat to a chair or box | Depth and control on the way down | depth, trunk lean, knee alignment | Above parallel (1st), trunk lean (2nd) |
| Knee-to-wall ankle mobility | Ankle bend | heel, depth, trunk lean | Heel lift (1st), above parallel (2nd) |
| Standing calf stretch | Back of the lower leg | heel | Heel lift (2nd) |
| Side-lying clamshells | Control of the outside of the hip | knee alignment, left-right | Knee inward (1st), uneven inward movement (2nd) |
| Glute bridge | Hip extension, both sides | knee alignment, left-right | Knee inward (2nd), uneven hips (2nd) |
| Supported split squat | One leg at a time | left-right, knee alignment | Uneven knees, uneven knee angles, uneven hips (1st) |
| Wall-facing squat | Upright torso | trunk lean | Trunk lean (1st) |
| Slow tempo bodyweight squat | Whole squat, slowly | general | Not auto-suggested by the engine (kept for the Phase 3 fallback) |

The per-observation order is `EXERCISES_FOR_OBSERVATION`. A test checks that every mapped exercise exists and lists that observation.

## Review process (to do before the library is called reviewed)

1. A qualified professional (for example a physiotherapist or certified strength coach) reads each entry: instructions, purpose, safety and mapping.
2. Changes are made in `exerciseLibrary.ts`.
3. Only then set `review.status = "reviewed"`, `reviewer` (name and role) and `reviewedOn`, and bump `LIBRARY_VERSION`. Never fill these in without a real review.
