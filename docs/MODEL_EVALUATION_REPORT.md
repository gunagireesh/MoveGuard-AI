# Phase 5 model evaluation report

All numbers come from `reports/ml_evaluation/evaluation.json` and `gated_test.json` (training run 2026-12-10, 03:42 UTC). The "positive" class is **bad**.
The false-positive rate is the share of **good** sessions that were flagged as bad.

## Sample counts

| | Sessions | Participants | Good | Bad |
|---|---|---|---|---|
| Train | 47 | 16 | 26 | 21 |
| Validation | 11 | 3 | 5 | 6 |
| Test | 13 | 4 | 6 | 7 |

## 1. Train → validation (11 sessions, 3 participants)

| Model | Accuracy | Macro-F1 | FPR | Confusion [[TN, FP], [FN, TP]] |
|---|---|---|---|---|
| Rule baseline | 0.455 | 0.450 | 0.60 | [[2, 3], [3, 3]] |
| Logistic regression | 0.909 | 0.906 | 0.20 | [[4, 1], [0, 6]] |
| Random forest | 0.909 | 0.906 | 0.20 | [[4, 1], [0, 6]] |
| Gradient boosting | 0.727 | 0.727 | 0.20 | [[4, 1], [2, 4]] |

With 11 sessions from 3 people, these numbers are very noisy, which is why the selection uses grouped CV.

## 2. Participant-grouped CV on train+val (58 sessions, 19 participants, 5 folds × 10 repeats)

| Model | Macro-F1 mean ± sd | OOF accuracy | OOF FPR | OOF ROC AUC | OOF Brier | OOF macro-F1 front / side |
|---|---|---|---|---|---|---|
| Rule baseline | 0.502 ± 0.000 | 0.517 | 0.355 | 0.563 | 0.317 | 0.508 / 0.493 |
| **Logistic regression** | **0.687 ± 0.026** | 0.690 | 0.323 | 0.760 | 0.202 | 0.770 / 0.561 |
| Random forest | 0.703 ± 0.030 | 0.724 | 0.226 | 0.763 | 0.201 | 0.770 / 0.653 |
| Gradient boosting | 0.703 ± 0.035 | 0.724 | 0.226 | 0.765 | 0.195 | 0.639 / 0.807 |

"OOF" means out-of-fold: predictions averaged over the 10 repeats.

Plots:
- [model comparison](../reports/plots/model_comparison_cv.png)
- [OOF confusion](../reports/plots/confusion_oof_selected.png)
- [calibration](../reports/plots/calibration_oof_selected.png)
- [coefficients](../reports/plots/lr_coefficients.png)

**Selection: logistic regression.** Random forest and boosting scored 0.016 higher, which is under the pre-set 0.05 margin.
At that margin, the exact browser port and the per-feature explanations decide.

## 3. Held-out test (13 sessions, 4 new participants): selected model

| Metric | Value |
|---|---|
| Accuracy | 0.615 (8 of 13) |
| Macro-F1 | 0.606 |
| Precision / recall, bad | 0.625 / 0.714 |
| Precision / recall, good | 0.600 / 0.500 |
| False-positive rate (good flagged bad) | 0.50 (3 of 6) |
| False-negative rate (bad called good) | 0.29 (2 of 7) |
| ROC AUC / Brier | 0.690 / 0.237 |

Confusion matrix (rows = true, columns = predicted):

| | pred good | pred bad |
|---|---|---|
| true good | 3 | 3 |
| true bad | 2 | 5 |

By view:

| View | n | Accuracy | Macro-F1 | Confusion |
|---|---|---|---|---|
| Front | 7 | 0.714 | 0.708 | [[2, 1], [1, 3]] |
| Side | 6 | 0.500 | 0.486 | [[1, 2], [1, 2]] |

The rule baseline on the same test set:
- Accuracy 0.538.
- Macro-F1 0.536.
- FPR 0.33.

## 4. What the app actually shows on the test sessions

The app runs the input checks first, so many sessions get no verdict.
These are the 16 front/side test videos, including the excluded ones, from `gated_test.json`:

| Status | Sessions |
|---|---|
| Not reliable for this view (side) | 8 |
| Uncertain (P(bad) between 0.35 and 0.65, or outside the training range) | 4 |
| Insufficient data (fewer than 3 reps) | 1 |
| **Verdict given** | **3, all 3 correct** |

Three correct verdicts is far too few to estimate accuracy. It only shows that the uncertainty gates hold back the borderline cases.

## 5. Investigating the weak performance

- **The side view is close to chance.** Logistic regression on side sessions alone scored 0.54 CV macro-F1 (0.61 with joint features only), against 0.73 to 0.75 for front only. These are diagnostic runs on train+val only and were not used for selection.
  - Gradient boosting did better on side out-of-fold (0.81), but with only 26 side sessions that could be noise.
  - **Action taken:** the app shows no verdict for side view. This decision comes from the CV evidence, not the test set.
- **Labels mean different things for different people.** In train+val, front "bad" sessions were on median shallower (front knee angle 136° vs 116°, depth 0.37 vs 0.45) and faster (rep 1.07 s vs 1.27 s).
  - One "bad" test video (subject_023) instead had large left/right knee differences. That puts it outside the training range, so the app calls it "uncertain".
  - The dataset does not say which fault each bad video shows, so a single "bad" class mixes faults.
- **The app's Phase 3 rules do not separate the dataset labels** (macro-F1 ≈ 0.50). The rules flag specific movement events. The dataset's "bad" label is broader.
- **Too little data.** 58 sessions for fitting is too few for confident estimates. The CV standard deviation and the gap between validation (0.91) and test (0.61) show how unstable the numbers are.

## 6. Confidence

P(bad) comes from logistic regression. The out-of-fold Brier score is 0.20, and the calibration plot has only 5 bins of about 12 sessions each.
That is not enough to verify calibration. So **the app shows no confidence percentage**. It shows a verdict only when P(bad) ≤ 0.35 or ≥ 0.65 and all inputs are within the training range; otherwise it says "Uncertain".

## 7. Export checks

| Check | Rows | Max absolute difference |
|---|---|---|
| JSON spec vs scikit-learn | 71 | 0 |
| ONNX (onnxruntime 1.32) vs scikit-learn | 71 | 1.3e-7 |
| TypeScript app vs Python pipeline on 4 real videos (2 from test participants, 1 side): rep counts, bottom times, all 16 features, status, label | n/a | P(bad) < 1e-4 |
