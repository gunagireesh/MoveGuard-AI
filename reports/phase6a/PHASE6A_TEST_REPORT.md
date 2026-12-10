# Phase 6A test report

Date: 2026-12-10. Git checkpoint before any change: tag `pre-phase6a-checkpoint` (commit 6c7e094).

## 1. Pre-change inspection

| Check | How | Result |
|---|---|---|
| Camera tracking | Real app in Chrome with a fake camera playing dataset videos (subject 016 front and side, converted to y4m), live MediaPipe | Full body detected, sessions ran, no console errors |
| Rep counting | Same runs, 20 s each | Front: 3 reps (1 not counted). Side: 8 reps |
| Joint angles | Same runs | Front 2D knee angles 101° / 111°. Side knee 89°, hip 101°, trunk 20° |
| Existing unit tests | `npm test` | 59 / 59 passed |
| Experimental model unchanged | Archive `SHA256SUMS.txt` | 20 / 20 OK; production JSON identical to the baseline; app copy SHA-256 9ada06e9… |
| Phase 5B data preserved | Folder listing and checksums | A1 labels empty; A2.json unchanged (SHA-256 starts db7f82d8, not opened); adjudicator folder and key present (key not opened) |

## 2. Feedback engine scenarios (`npm test`)

Synthetic test poses run through the real Phase 3 analyser, then the engine. 26 new tests, all passing.

| Required scenario | Test(s) | Verified |
|---|---|---|
| Good movement | Front and side good sessions | No findings, no exercises, categories "within reference" with their measured values |
| Knee alignment deviation | Left knee inward 30 px | Finding names the left knee only, value in hip widths inward, reference 0.15, 2D caveat, clamshell suggested with the reason "Left knee moved inward in 5 of 5 reps" |
| Insufficient depth | Side half squats | "Stayed above parallel", knee angle above 100°, wording says partial depth is not wrong, box squat suggested |
| Trunk lean | Side, lean × 1.5 | Lean above 45° reported, level-camera caveat, wall-facing squat suggested |
| Missing landmarks | Knees hidden; heel points unclear | No reps → no feedback, tracking tips shown; heel not assessed when heel points are unclear, even with a real heel rise |
| Uncertain measurements | Low visibility; one-off pattern; borderline value; rep with lost tracking; only 1 rep | Low-visibility reps excluded (analyser rules fired, engine gave nothing); one-off = "occasional" with no exercises; borderline note; reliability "reduced", "based on 3 of 4 reps"; 1 rep = no feedback |
| Unsupported camera view | Front vs side; person facing camera in side view | Each category assessed only from its view, with the reason; wrong view = no feedback |
| Multiple observations | Side depth + lean; front both knees + hips | Several findings, exercises merged without duplicates, capped at 4 |
| Exercise library | Field and mapping checks | Every exercise complete, unreviewed, no injury claims; mapping only uses relevant exercises |
| Adaption drafts | 6 checks | See `adaption/README.md` |

Every test also checks that each finding has a measurement, value, reference and explanation, that each exercise has a reason and safety notes, and that the report contains no diagnostic or injury wording.

## 3. Full suites, lint and build

| Suite | Result |
|---|---|
| Frontend (`npm test`, includes the Python–TypeScript parity test) | 85 / 85 passed (59 existing + 26 new) |
| `npm run lint` (oxlint) | 0 warnings, 0 errors |
| `npm run build` (tsc + vite) | Built |
| Python: training 17, annotation 18, ml 11 | All passed (unchanged) |

## 4. Real-app check (dataset videos through the fake camera)

Three runs after the change, 20 s each, Chrome, live MediaPipe:

| Video | Reps | Categories | Findings | Exercises | Results page |
|---|---|---|---|---|---|
| s016 bad, front | 3–4 | knee alignment within reference; left-right occasional; depth, trunk, heel "not in this view" | Knee angle difference (occasional) | None | Same result shown |
| s016 bad, side | 8 | depth, trunk lean, heel within reference; knee/left-right "not in this view" | None (one earlier run: heel lift, occasional) | None | Same result shown |
| s016 good, front | 6 | left-right occasional or "stood out" depending on the run | Uneven hips / knee differences | Split squat, glute bridge in the run where hips were consistent | Same result shown |

No console errors. Screenshots: `dashboard_front_view.png`, `dashboard_side_view.png`.

Observations:

- The dataset's "good"/"bad" labels are whole-video labels and do not map onto these rules, so these runs check that the pipeline works, not that the feedback is correct.
- Results near a reference value changed between runs of the same video (the looping fake camera captures a different set of reps each time). The engine marks these as occasional or borderline, as designed, but it shows that thresholds need validation on real labelled reps.

## 5. Not tested

- A live person in front of a real camera (needs the owner's test).
- Phones and small screens in a real browser (CSS has a narrow-screen rule; not checked on a device).
- Whether the feedback is correct for real squats: no verified rep labels exist yet (Phase 5B postponed).
