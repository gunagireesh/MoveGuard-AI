# MoveGuard AI final deck (v4): slide-by-slide quality audit

**File:** `MoveGuard_AI_Unscripted26_Final_v4.pptx` (+ `.pdf`), 11 Dec 2026. It has 10 slides, matching the official template structure. The v1, v2 and v3 files are kept unchanged.

**Checks run**
- `validate.py --original template.pptx` passed, and the package contains exactly 10 slide parts.
- All 10 slides were rendered at 150 dpi and inspected for spacing, readability, image quality, diagrams and overflow.
- A text search found no `[ADD`, TODO or placeholder text.
- No application code was changed and no model was trained.

## Your 9 corrections

| # | Request | Done |
|---|---|---|
| 1 | Remove the injury-statistic placeholder (slide 2) | Yes. The line now reads "Problem framing: Unscripted ’26 Track 04 brief. Comparison is an illustration, not measured data." The placeholder note was also removed from the speaker notes. |
| 2 | Replace the angle-accuracy placeholder (slide 4, was 5) | Yes, with your exact sentence, still tagged PLANNED. |
| 3 | Merge the comparison slide into "Not just a rep counter" and remove it | Yes. The standalone slide is deleted. The rep-counter panel keeps its framing and adds a line underneath: "Versus mirror checks or wearables: no extra hardware, and video is designed to be processed in the browser." The other comparison points (joint angles, explanation, measurement quality) were already rows in the panel. |
| 4 | Tagline (slide 1) | Yes: "See the movement. Understand the pattern. Move better." |
| 5 | Replace "Shows how sure it is" (slide 3) | Yes, with your exact wording. To avoid implying model confidence, "certainty" was also replaced elsewhere: slide 4 now says "value, reference and tracking quality", the slide 9 Innovation card matches, and the speaker notes for slides 3 and 4 were updated. |
| 6 | Verify 85 frontend + 46 Python tests | Matches `reports/phase6a/PHASE6A_TEST_REPORT.md`: "85 / 85 passed (59 existing + 26 new)" and "Python: training 17, annotation 18, ml 11, All passed" (17 + 18 + 11 = 46). Git shows no code changes since that commit (3f975ea), and the repo has 17, 18 and 11 Python test functions. The suites were **not re-run** here, because the sandbox can't install the packages. |
| 7 | Team names, registration numbers and roles | Names and numbers match your list exactly (see slide 10 below). **The roles are not confirmed yet:** they follow the order you listed them in. |
| 8 | Inspect all 10 slides | Done. See the next section. |
| 9 | Keep useful speaker notes | All 10 slides keep SAY / TECHNICAL / EMPHASISE / LIKELY QUESTION. Only the slides that changed were edited, and the slide-number references were updated. |

## Slide by slide

1. **Title.** The tagline is updated and the project name is still the dominant element. The skeleton figure is an illustration, not app output. Clean, no overlap.
2. **Problem.** The placeholder is gone. The source line fits on one line inside the panel. Users panel unchanged.
3. **Solution.** The new comparison row wraps cleanly to two lines. The "Rep counter" and "MoveGuard AI" column headers sit on two lines each and don't collide. The added line fits above the panel edge.
   - The real screenshot is sharp (about 600 dpi in place). At 2.5 inches wide, its small text is not readable from a distance. It works as evidence that the prototype exists, so tell the audience what it shows.
4. **Impact.** Row spacing was adjusted so the three-line angle-accuracy text clears its divider. Every item in the validation column is TARGET or PLANNED. No result is claimed.
5. **AI feedback layer (04 · Adaption).** Unchanged from v3. It points to slide 8 for Gemini and ElevenLabs. The diagram is readable.
6. **Architecture.** Unchanged. It shows rule-based logic deciding all output and the experimental classifier as comparison only. The smallest text (box descriptions) is about 9 pt, which is the densest point in the deck but readable on a projector.
7. **Tech stack.** Unchanged. Its footer test counts match the report.
8. **Gemini API and ElevenLabs.** Unchanged (v1 form). Both are PLANNED · OPTIONAL, and each award-fit line says the core app works without it.
9. **Prototype and evidence.** The Innovation card now says "tracking quality". The 62% appears only here, as a footnoted experimental baseline limited by video-level labels.
10. **Team.** Matches your list:
    - 01 LEAD Sandala Guna Gireesh, CH.SC.U4CYS24048
    - 02 Paanchananam Sai Keerthan, CH.SC.U4CYS24065
    - 03 Ketan Guthala, CH.SC.U4CYS24024
    - 04 CHITTELA TEJ AVINASH REDDY, CH.SC.U4CYS24011

    The college appears once under the team name, and the 8-hour plan fits inside the margins.

## Content safety

- **Numbers:** the only numbers used are 62% (8/13, footnoted), 6 areas, 8 exercises, 9 drafts, 85 + 46 tests, 150 videos, 25 participants and 33 landmarks. All come from project reports.
- **Claims:** no clinical, diagnostic or injury-prediction claims. Privacy is described as designed, not proven.
- **Status labels:** BUILT, EXPERIMENTAL, PLANNED, TARGET and OPTIONAL are unchanged and accurate.

## Before you submit

1. **Confirm the role mapping**, or tell me the right one: Gireesh app and camera, Sai Keerthan ML and data, Ketan backend and AI feedback, Tej Avinash pitch and testing.
2. **Open the PPTX in PowerPoint** and check line breaks on slides 3, 5 and 6. The preview here substitutes Trebuchet MS, so wrapping can differ slightly.
3. **Name casing (optional):** member 04's name is in capitals, exactly as you gave it. The other names are in title case.
