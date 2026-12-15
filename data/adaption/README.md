# MoveGuard Exercise Coach training data (draft)

Prepared 2026-12-15. **Status: unreviewed draft. 0 of 208 examples have been reviewed by a person.**
Nothing has been uploaded to Adaption, no credits were spent and no training was started.

| File | Purpose |
|---|---|
| `moveguard_coach_training.csv` | The dataset: 208 rows, columns `Prompt` and `Completion` (UTF-8, quoted, multi-line cells) |
| `moveguard_coach_review.csv` | Review sheet, not training data. The same rows in the same order, with category, plain question, source files and empty review fields |

## Genuinely reviewed examples: 0

- The 208 examples here were written by Claude (AI assistant) and checked by software and by Claude. That is not a human review.
- The 9 earlier drafts in `adaption/drafts/` are also all `pending_human_review`. They were not copied into this file.
- Rep labels: 0 of 1,197 movements and 0 of 36 calibration items in the project's label exports. No label file was used or opened.
- No physiotherapist, doctor or qualified coach has approved any wording, including the safety answers.

## What is in it

| Category in the review sheet | Rows | Covers |
|---|---|---|
| `progress` | 26 | Rep counts, targets, uncounted squats, session time, history |
| `depth`, `knee`, `symmetry`, `trunk`, `heel` | 54 | What each camera view measured and how to describe it |
| `tracking` | 20 | Camera position, missing joints, wrong view, low tracking, privacy |
| `summary` | 10 | Feedback after a rep or session, and when no feedback can be given |
| `measure`, `scope` | 18 | What the app can and cannot measure, and off-topic requests |
| `technique`, `routine`, `motivation` | 26 | Squat technique, library exercises, warm-up, cool-down, beginner routine |
| `rest`, `fatigue` | 17 | Rest between sets, stopping early, tiredness (which the app cannot measure) |
| `safety` | 33 | Pain, dizziness, breathing difficulty, chest symptoms, falls, medical questions |
| `emergency` | 4 | What SOS, the check-in and the emergency contact do and do not do |

## How the examples were prepared

1. **Facts came from the app.** Each row lists its source files in the review sheet: the rule-based assistant, the safety message, the feedback engine, the exercise library, the squat rules and the assistant's system prompt.
2. **Workout numbers came from the app's own code.** 111 prompts carry a `WORKOUT_CONTEXT` block. The contexts were produced by running the app's unmodified `SquatAnalyzer` and context builder on the stick-figure poses in `frontend/src/features/squat/__tests__/poseFixtures.ts`: 50 simulated sessions, plus 2 "no workout yet" contexts. **They are simulated. No real person was measured.**
3. **The other 97 prompts are the question alone**, as the app sends it when workout sharing is off.
4. **Completions were written by hand by Claude** for each context.

The prompt layout is the one `build_messages()` in `backend/app/assistant.py` produces. If the trained model is used in the app, send it prompts in this same layout.

Not used: exercise videos, landmarks or features extracted from them, the dataset's good/bad video labels, the experimental model's output, saved user sessions, profiles or contacts.

## Checks that were run

| Check | Result |
|---|---|
| Exact duplicate prompts or completions | 0 |
| Near-duplicates (text similarity) | 2 pairs, read and kept: two safety answers about different symptoms, and one question asked in two camera views, which needs two answers |
| Every number in a completion appears in its prompt or in the app's own text | Passed |
| Rep counts, last-rep numbers and camera view match the context | Passed |
| When a prompt includes a workout, exercises are named only where the feedback engine suggests them for that session | Passed |
| Shared facts agree across rows (rest time, camera distance, reference angles, weekly frequency, history size) | Passed |
| Every `safety` row says to stop or hold off, states a limit, names a doctor and gives 112 | Passed |
| Emails, phone numbers, names, file paths, dataset participant IDs | None found |
| Prompts rebuilt with the backend's `build_messages()` | 208 of 208 identical |

These checks catch mismatched facts and wording. They cannot judge whether advice is good, so they do not replace a human review. Contradictions were checked with the shared-fact rules above and by Claude reading the rows.

## Quality limitations

- **Simulated numbers are cleaner than real ones.** Most contexts show about 100% tracking and very regular reps. Real sessions will be messier.
- **The app's reference values are not validated.** The 45° trunk lean, 100° knee angle and the others are starting values. Completions call them the app's references and never a medical standard.
- **General advice is unreviewed.** Rest of 60 to 90 seconds, the beginner routine, warm-up, cool-down and exercise amounts are copied from the app's existing text, which cites no source.
- **Safety wording needs a qualified reviewer.** It follows the app's fixed safety message. Keep that fixed message in front of any trained model.
- **The emergency numbers are for India only** (112, and 108 for an ambulance).
- **Small and single-style.** 208 English, single-turn examples by one author, for bodyweight squats only. There are no multi-turn chats and no other languages.
- **No held-out set.** Set some reviewed rows aside for evaluation before training.

## Before any upload

1. A person reads each row in `moveguard_coach_review.csv` and fills in `ReviewStatus` (`approved`, `changes_requested` or `rejected`), `ReviewedBy` and `ReviewDate`. A qualified professional should read the `safety`, `rest`, `fatigue`, `routine` and `technique` rows.
2. Apply corrections to the same row in the training CSV, and remove rejected rows from it.
3. Upload only approved rows, with `Prompt` mapped to prompt and `Completion` mapped to completion, and only with the owner's go-ahead.

`adaption/export_for_adaption.py` reads only the older JSONL drafts. It does not check this CSV, so nothing automatic stops unreviewed rows from being uploaded.
