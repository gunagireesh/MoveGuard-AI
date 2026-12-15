# MoveGuard AI: Round 1 deck quality audit

File: `MoveGuard_AI_Unscripted26_Final.pptx` (+ `.pdf`), built on the official Unscripted template on 10 Dec 2026. The original template and the 9 Dec draft (`round1/MoveGuard_AI_Round1.pptx`) were not changed.

Checks performed: `validate.py --original template.pptx` passed. Every slide was rendered to an image and inspected. A placeholder-text search found no leftovers. The PDF has 10 pages.

## 17-point checklist

| # | Check | Result |
|---|---|---|
| 1 | All 10 template slides present, none added or removed | Pass |
| 2 | Exactly 4 members, names and registration numbers correct, no 5th row | Pass (5th table row removed) |
| 3 | Team name THE FANTASTIC FOUR | Pass (slides 1 and 10) |
| 4 | Track 04 · Catching Injuries Before They Happen | Pass (slide 1) |
| 5 | Unscripted theme kept (black, off-white, orange, template type, grid, margins) | Pass |
| 6 | Problem clear, primary vs secondary users | Pass (slide 2) |
| 7 | Solution one-liner and 4-step flow | Pass (slide 3) |
| 8 | Architecture matches the requested pipeline, built vs planned marked | Pass (slide 6) |
| 9 | AI roles separate: Python classifier vs Adaption feedback model | Pass (slides 5, 6) |
| 10 | Progress vs proposal clear | Pass (status chips on slides 3, 4, 6, 7, 8; status card on slide 9) |
| 11 | No fabricated metrics | Pass. Only numbers used: 62% (8/13), 6 areas, 8 exercises, 9 drafts, 85 + 46 tests, 150 videos, 25 participants. All are from project reports |
| 12 | No clinical or diagnostic claims | Pass ("educational, not a diagnosis or injury prediction") |
| 13 | No overlapping elements | Pass after fixes |
| 14 | No cut-off text | Pass after fixes (see font note) |
| 15 | Diagrams readable | Pass. The smallest diagram text is about 9 to 10 pt, on slide 6 |
| 16 | Speaker notes on every slide | Pass (SAY / TECHNICAL / EMPHASISE / LIKELY QUESTION) |
| 17 | Consistent names, college, status labels | Pass |

## Slide by slide

1. **Title.** The project name is the dominant element, with the tagline and an illustrated squat skeleton on the ECG line. Criteria served: problem, innovation.
2. **Problem.** Three problems, a with/without-feedback comparison (marked as an illustration) and the user panel. Criteria: problem understanding, impact.
3. **Solution.** The one-liner, four BUILT step cards and a comparison with a rep counter. Criteria: innovation, feasibility.
4. **Impact.** Three indicators, each labelled BY DESIGN, BUILT or TARGET. A separate "results so far vs targets" row shows 62% marked EXPERIMENTAL and the rest marked TARGET or PLANNED. Criteria: impact, feasibility.
5. **Adaption.** DATA, PREPARE, TRAIN, TEST, labelled PLANNED. A footnote says Adaption does not train the classifier and that a fallback exists. Criteria: use of AI.
6. **Architecture.** On-device zone, FastAPI, the Adaption model, the rule engine with template fallback, the exercise library, and offline training. Includes a legend. Criteria: feasibility, use of AI.
7. **Tech stack.** Eight groups with status chips and a feasibility footer. Criteria: feasibility.
8. **Gemini and ElevenLabs.** Both optional and planned, with a bounded role and an illustrative spoken cue. No award claims. Criteria: use of AI, innovation.
9. **Extra.** User journey, a real screenshot (captioned as dataset video input), status, innovation, dataset, privacy and safety. Criteria: all five.
10. **Team.** Four members, college on each row. Criteria: feasibility.

## Fixes made during visual QA

- Widened status chips and turned off wrapping, so "EXPERIMENTAL RESULT" and "PLANNED · OPTIONAL" stay on one line.
- Moved the cover figure so the "KNEE ANGLE" label no longer touches an ECG spike.
- Shortened the slide 2 problem rows and spaced them out.
- Shortened a slide 3 row label that wrapped.
- Changed the slide 6 exercise library box text, which overflowed.
- Set slide 10 names to 17 pt, so long names fit in two lines at most.
- Moved the slide 8 "EXAMPLE SPOKEN CUE" label above the bubble, where it had been crossing the callout tail.

## Limitations and items for the team

- **Font preview.** The template uses Trebuchet MS. The renderer here substitutes another font, so the line breaks in the PDF are approximate. Open the PPTX in PowerPoint and check slides 6, 7 and 9 for wrapping before submitting.
- **Tagline.** "Understand the risk" is kept as you asked. A judge could read it as injury prediction. "Understand the pattern" is a safer alternative if you want one.
- **Cover figure** is an illustration, not app output. No live-camera skeleton screenshot exists yet. Slide 9 uses only the real results-page screenshot.
- **Exercise library** (8 exercises) has not been professionally reviewed. The slides and notes say so.
- **Awards slide.** The "Awards & Submission" upload was not found. Award names were taken from Track Brief page 8 (SM.01 Adaption, SM.02 Gemini API, SM.03 ElevenLabs).
- **Pilot size** for the planned user check is not set. The notes say it will be fixed before the pilot.
- **Team roles** are not on slide 10 because they were not given.
