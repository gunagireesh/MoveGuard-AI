# MoveGuard AI deck v3: changelog and placeholders (11 Dec 2026)

File: `MoveGuard_AI_Unscripted26_Final_v3.pptx` (+ `.pdf`). It has 11 slides, which is within your limit of 11. The v1 and v2 files are kept unchanged.

**v3 change (your request):** the Gemini API and ElevenLabs slide is restored as slide 9, in its v1 form. It keeps the PLANNED · OPTIONAL tags, the Gemini flow, the illustrative spoken cue and the two "core app works without it" award-fit lines. To avoid repeating it, slide 6 (AI feedback layer) was trimmed: the Gemini option, the ElevenLabs box and the two award-fit lines were removed. Slide 6 now shows only rule-based templates (BUILT) and the Adaption-tuned model (PLANNED), and points to slide 9 for the optional add-ons. No slide was deleted.

The design, fonts, colors, status tags, privacy wording and "not a diagnosis" wording are unchanged. Every slide still has SAY / TECHNICAL / EMPHASISE / LIKELY QUESTION notes, and the notes are updated on every slide that changed. The file passes `validate.py --original template.pptx`. All 10 slides were rendered and checked for overlap and cut-off text.

## Slide order (v3)

| v3 | Slide | Was (v1) |
|---|---|---|
| 1 | Title | 1 (unchanged) |
| 2 | 01 Problem | 2 |
| 3 | 02 Solution | 3 |
| 4 | **Why MoveGuard AI** (new) | n/a |
| 5 | 03 Impact | 4 |
| 6 | 04 AI feedback layer: roadmap | 5 (Gemini and ElevenLabs content moved to slide 9) |
| 7 | 05 Architecture | 6 |
| 8 | 06 Tech stack | 7 (unchanged) |
| 9 | **Optional: Gemini API and ElevenLabs** (restored) | 8 (as in v1) |
| 10 | Extra: Prototype and evidence | 9 |
| 11 | 07 Team | 10 |

## Changes by slide (v3 numbers)

**1. Title.** No change.

**2. Problem (request 5).** The source line now starts with `[ADD: one verified injury statistic + source]`. All other wording is the same. Notes say what to do with or without the statistic.

**3. Solution (request 3).** The four steps are now a compact vertical list. Each step keeps its BUILT tag. The real Phase 6A results-page screenshot sits beside them, captioned "Input: a dataset video played through a test camera, not a live user." The "Not just a rep counter" panel and the one-liner are unchanged. Notes are updated.

**4. Why MoveGuard AI (new, request 8).** This table compares mirror or video self-checks, wearables, generic pose or rep-counter apps, and MoveGuard AI. The rows are hardware needed, joint angles, per-observation explanation, certainty, and on-device privacy. All claims are qualitative, with "Varies" where it depends on the product. A footnote says it is a category comparison, not a tested benchmark. New notes.

**5. Impact (request 1).** The 62% headline is removed. The slide now has two blocks:
- **What works today:** one camera, no wearables (BY DESIGN); per-rep joint-angle measurements; explainable observations (value, reference, certainty); 6 reported areas; 85 frontend + 46 Python tests pass (all BUILT).
- **Validation plan:** rep-level detection (TARGET), angle accuracy `[ADD: angle error vs manual measurement on N frames]` (PLANNED), feedback-understanding pilot (PLANNED), expert agreement (PLANNED).

The footer says no validation result is claimed yet and points to slide 10. New notes.

**6. AI feedback layer: roadmap (request 2).** In v2 this merged the old Adaption slide and the Gemini/ElevenLabs slide. In v3 the Gemini and ElevenLabs parts are back on their own slide (9).
- Flow: Movement findings (BUILT) → Exercise library check (BUILT) → Feedback writer → Feedback on screen (BUILT).
- The Feedback writer has two options: rule-based templates (BUILT, used today) and the Adaption-tuned model (PLANNED).
- The Adaption DATA / PREPARE / TRAIN / TEST steps are kept in compact form.
- The footnote reads: "The core app works without the Adaption model: rule-based text is the fallback. Adaption does not train our squat-video classifier."

New notes.
- *Wording note:* you wrote "Python findings", but the slide says "Movement findings (from rule-based checks)". In the app, findings come from the browser (TypeScript) rule engine. Python is only used to train the offline model, so "Python findings" would be inaccurate.

**7. Architecture (request 4).** In the main on-device row, "Movement classifier" is replaced by "Rule-based checks: decide every observation today" (BUILT). The session classifier is now a separate EXPERIMENTAL box marked "comparison only; does not decide output". This matches the app, whose results page says the model "is not used for the feedback or exercises above". "Rule-based feedback" is labelled "used today; later the fallback". The footer reads "Today, rule-based logic produces all user-facing feedback. Only findings, never video, would reach the backend." The on-device, video-stays-local zone is unchanged. Notes are updated.

**8. Tech stack.** No change.

**9. Gemini API and ElevenLabs (restored in v3).** Same as v1 slide 8. Speaker notes are the v1 notes.

**10. Prototype and evidence (requests 1 and 7).** The section label is now "EXTRA · WHAT EXISTS TODAY", and the title changed from "Journey, prototype, data and safety" to "Prototype and evidence". The screenshot moved to slide 3. The four cards (status, innovation, dataset, privacy and safety) now sit in one row. A new "Evidence so far" box lists the tests, a pointer to the screenshot, and the 62% baseline. Its footnote says the baseline is "limited by video-level labels and a small test set. Not used for feedback; not our final model." Notes are updated.

**11. Team (request 6).** The college column is replaced by ROLE, and the college now appears once under the team name. The lead mark stays on 01. A proportional 8-hour finale timeline is added (0–1, 1–3, 3–5, 5–6, 6–7, 7–8 h) with your exact steps. Notes are updated.

**Terminology (request 9).** "ADAPTION" is spelled correctly: it is the platform's own name, as used in the official template ("04 · Adaption"). The deck consistently uses "Adaption", "Adaptive Data", "AutoScientist" and "Adaption-tuned model". The architecture node "Adaption feedback model" was renamed to "Adaption-tuned model" to match.

## Fact checks

- **85 frontend + 46 Python tests.** These come from `reports/phase6a/PHASE6A_TEST_REPORT.md` (85/85 frontend; Python 17 + 18 + 11). Git shows no code changes since that commit (3f975ea). I counted the Python test functions in the repo: training 17, annotation 18, ml 11. I could not re-run the suites from here, because the device sandbox has no Python packages or network access and the frontend's native binaries are for Windows. Re-run with `npm test` and `pytest` on your PC before the pitch if you want a fresh confirmation.
- **The classifier does not decide output.** Confirmed in the app: the results page says the experimental model "is not used for the feedback or exercises above". The feedback engine code does not reference the model.

## Placeholders you must fill (or remove before submitting)

1. **Slide 2:** `[ADD: one verified injury statistic + source]`. If you have no verified statistic, delete the bracketed text and keep the rest of the line.
2. **Slide 5:** `[ADD: angle error vs manual measurement on N frames]`. If you have not measured this, replace it with something like "Compare app angles with manual measurement on a sample of frames" and keep it marked PLANNED.

## Please confirm

- **Role mapping.** Roles were assigned in the order you listed them: Gireesh (lead) app and camera, Sai Keerthan ML and data, Ketan backend and AI feedback, Tej Avinash pitch and testing. Tell me if the assignment is different.
- **Font check.** The preview font here differs from Trebuchet MS. Check line breaks in PowerPoint on slides 3, 6, 7 and 9.
