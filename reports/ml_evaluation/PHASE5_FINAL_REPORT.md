# Phase 5 final report: MoveGuard AI squat form model

Date: 2026-12-10. Git: checkpoint `pre-phase5-checkpoint` (8e85518), followed by the Phase 5 commit 309927f.
Phase 6 (Adaption) has **not** been started.

## A. Dataset readiness findings
- 150 squat videos from 25 participants; 1,666 counted reps.
- **No repetition-level labels:** 0 of 1,666 reps are verified, and 0 of 1,071 annotation rows are filled. So **no rep-level classifier was trained.**
- Labels exist only per video, so the model works per **session**: one front or side recording of 3 or more reps.
- **5 pairs of byte-identical videos** were found in the public dataset. 3 pairs carry opposite labels and 2 pairs would leak between train and validation. All 10 files are excluded.
- The splits are participant-wise with no overlap. Participant IDs are preserved everywhere.
- Missing values follow the per-view rules. Front view has no trunk, hip-angle or heel values; side view measures only the near side. Heel lift is missing in 2 of 32 side sessions.
- After applying "3 or more reps and 80% or more tracking", **71 sessions** remain:
  - train: 47 sessions, 16 participants;
  - val: 11 sessions, 3 participants;
  - test: 13 sessions, 4 participants.
  - These are participants with at least one included session. The split manifest has 17 train, 4 validation and 4 test participants; subject_007 (train) and subject_005 (validation) had no session that passed the inclusion rules (clarified 2026-12-10).
- Report: `reports/ml_evaluation/DATASET_READINESS_REPORT.md`.

## B. Features used
- 16 session features, each the median over reps:
  - **Common:** view flag, depth, rep duration, descent time, ascent time, landmark visibility.
  - **Front view:** knee angle, left/right knee-angle difference, knee-inward movement (the knee-to-ankle proxy), left/right inward difference, hip tilt.
  - **Side view:** knee angle, hip angle, trunk lean, hip height vs knee, heel lift.
- No identifiers are used as features.
- Full table: `docs/ML_MODEL_DOCUMENTATION.md`.

## C. Models compared
Participant-grouped CV, macro-F1, mean ± sd:

| Model | Macro-F1 |
|---|---|
| Rule baseline (app thresholds) | 0.50 |
| Logistic regression | 0.69 ± 0.03 |
| Random forest | 0.70 ± 0.03 |
| Gradient boosting | 0.70 ± 0.04 |

## D. Methodology
1. Fit on train and score on validation.
2. Participant-grouped 5-fold CV on train+val, repeated 10 times. Preprocessing is fitted inside each training fold.
3. Selection rule, fixed in advance: the best CV macro-F1 wins, but random forest or boosting must beat logistic regression by 0.05 to be preferred.
4. Refit on train+val, then score the held-out test split once per protocol run.

The test split was scored in two runs: before and after a data bug fix (see I). The model and the rules were the same in both runs.

## E. Test results (13 sessions, 4 new people)
- Selected logistic regression:
  - accuracy 0.62 (8 of 13);
  - macro-F1 0.61;
  - recall: bad 0.71, good 0.50;
  - false-positive rate 0.50;
  - ROC AUC 0.69.
- By view:
  - front: 5 of 7 correct;
  - side: 3 of 6 correct.
- Rule baseline on the same sessions: accuracy 0.54.

## F. Confusion matrix (test, rows = true, columns = predicted)

| | good | bad |
|---|---|---|
| good | 3 | 3 |
| bad | 2 | 5 |

## G. Best model and why
**Logistic regression.** Random forest and boosting scored 0.016 higher in CV, which is under the pre-set 0.05 margin. Logistic regression:
- ports exactly to the browser (one dot product);
- explains each result from the measured features;
- had the same validation score as random forest.

## H. Export location
- **App format:** `models/production/squat_form_model.json`, copied to `frontend/src/features/squat/model/`. It matches scikit-learn exactly (difference 0).
- **ONNX:** `models/production/squat_form_model.onnx`. onnxruntime differs from scikit-learn by at most 1.3e-7.
- **Other files:** the joblib pipeline, `model_card.json` (version 0.1.0 and date), the checkpoints in `models/checkpoints/`, and the predict module `training/predict.py`.

## I. Integration status
**Integrated and tested.**
- `formModel.ts` and `modelFeatures.ts` port `training/features.py` and `predict.py`, and the session summary shows a "Form model (experimental)" card.
- The card shows a verdict only for front view with 3 or more reps, 80% or more tracking, all joints measured, inputs in the training range, and P(bad) outside 0.35 to 0.65. In every other case it states why there is no result.
- Side view gets no verdict, because CV showed it is near chance. No confidence percentage is shown, because calibration could not be verified.
- **Parity:** I ran the app's TypeScript and the Python pipeline on 4 real videos, 2 of them from test participants and 1 from the side view. Rep counts, bottom times, all 16 features, the status and the label match, and P(bad) is within 1e-4.
- The parity test found a Phase 4 bug: the Python rep window included the end frame. I fixed it and re-ran steps 04 to 06; rep counts and splits did not change.
- **Real-video app run:** I fed 3 held-out test videos to the Camera Assessment page as a fake camera, in Chrome. Camera tracking and rep counting kept working:

| Video | Reps (app / Python) | Card |
|---|---|---|
| subject_016 good front | 11 / 11 | "Resembles good" (correct) |
| subject_016 bad front | 6 / 6 | "Resembles bad" (correct) |
| subject_016 bad side | 11 / 12 | "No model result for this view" |

The side-view session captured about 29 s of a 30 s loop, which probably explains the missing rep. There were no console errors.

## J. Tests and results

| Suite | Result |
|---|---|
| `training/tests` | 17 passed: data validation, preprocessing, features, training, loading, ONNX, prediction gating |
| `ml/tests` | 11 passed |
| Frontend `npm test` | 59 passed, including model gating and Python/TypeScript parity |
| `npm run lint` | Clean |
| `npm run build` | Passes |

## K. Limitations
- Small dataset: 58 sessions used for fitting and 13 test sessions, so there is no claim of general accuracy.
- Labels are per video and "bad" mixes different faults. Half of the good test sessions were flagged bad.
- The side view is unreliable. Squat speed influences the result.
- Movement observations only: no diagnosis and no injury claims.
- Details: `docs/MODEL_LIMITATIONS.md`.
- Next step that would help most: fill the rep annotation template with two reviewers, and add more participants.
