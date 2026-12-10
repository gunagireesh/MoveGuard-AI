# MoveGuard AI squat form model (Phase 5)

> **Status: experimental session-level baseline.** The owner reviewed it on 2026-12-10 and did **not** approve it as MoveGuard AI's
> final movement classifier. It is kept unchanged as a comparison baseline: an archived copy with checksums is in
> `models/baselines/session_lr_v0.1.0/`, and the git tag is `phase5-session-baseline`. It stays visible in the app as
> "Form model (experimental baseline)" until a rep-level model trained on verified annotations has been evaluated and
> approved. See `docs/REP_ANNOTATION_WORKFLOW.md`.

| | |
|---|---|
| Name / version | `moveguard-squat-form` 0.1.0, trained 2026-12-10 03:42 UTC |
| Type | Logistic regression (L2, C = 0.5, balanced class weights), mean imputation, standardisation |
| Task | Session-level squat form: one front- or side-view recording of 3 or more reps → resembles "good" or "bad" form videos |
| Training data | Mendeley kgbb3yn47p v3 (CC BY 4.0), 58 sessions / 19 participants (train + val) |
| Libraries | Python 3.13, NumPy, pandas, scikit-learn 1.9.1 (pinned for skl2onnx 1.20), Matplotlib, Joblib, skl2onnx, onnxruntime |
| Evaluation | [MODEL_EVALUATION_REPORT.md](MODEL_EVALUATION_REPORT.md) |
| Limitations | [MODEL_LIMITATIONS.md](MODEL_LIMITATIONS.md) |
| Data and training | [DATASET_TRAINING_REPORT.md](DATASET_TRAINING_REPORT.md) |
| Usage | [MODEL_USAGE_GUIDE.md](MODEL_USAGE_GUIDE.md) |

## Pipeline

```
video frames ─ MediaPipe Pose (33 landmarks) ─ measureFrame (Phase 3 maths) ─ RepCounter + RepAccumulator
   ─ per-rep RepRecord (angles, inward, tilt, trunk, heel, timing, visibility, tracked frames)
   ─ session features (16, medians over reps) ─ input checks ─ logistic regression ─ result + explanation
```

The same steps exist twice and are tested against each other:

| Step | Python (training) | TypeScript (app) |
|---|---|---|
| Per-frame maths, rep counting | `ml/scripts/squat_features.py`, `04_build_features.py` | `measure.ts`, `repCounter.ts`, `analyzer.ts` |
| Session features | `training/features.py` | `modelFeatures.ts` |
| Input checks and prediction | `training/predict.py` | `formModel.ts` |
| Parity test | `ml/tests/make_parity_fixture.py` | `frontend/parity/parity.test.ts` |

## Features (exact order)

"View" says which camera view a feature is measured in. A feature from the other view is missing; it is imputed with the training mean and standardised to 0.

| # | Name | View | Meaning |
|---|---|---|---|
| 0 | view_side | all | 1 = side, 0 = front |
| 1 | peak_depth_median | all | Median hip descent ratio at the deepest point |
| 2 | rep_duration_s_median | all | Median rep duration (s) |
| 3 | descent_s_median | all | Median start → deepest point (s) |
| 4 | ascent_s_median | all | Median deepest point → standing (s) |
| 5 | visibility_mean | all | Mean MediaPipe visibility of 13 key landmarks over rep frames |
| 6 | front_knee_angle_median | front | Median of the mean left/right smallest front-plane knee angle (°) |
| 7 | front_knee_angle_lr_diff_median | front | Median left/right difference of those angles (°) |
| 8 | front_knee_inward_max_median | front | Median of the larger left/right knee-inward movement vs standing (hip widths): the knee-to-ankle proxy |
| 9 | front_knee_inward_lr_diff_median | front | Median left/right inward difference |
| 10 | front_hip_tilt_abs_median | front | Median absolute hip tilt change (share of leg length) |
| 11 | side_knee_angle_median | side | Median smallest knee flexion angle, near side (°) |
| 12 | side_hip_angle_median | side | Median smallest hip angle, near side (°) |
| 13 | side_trunk_lean_median | side | Median largest trunk lean from vertical (°) |
| 14 | side_hip_below_knee_median | side | Median (hip y − knee y) / leg length at the deepest point |
| 15 | side_heel_lift_median | side | Median heel rise (leg lengths); may be missing |

**Left/right difference** appears as features 7 and 9.
**Not used as inputs:**
- Participant ID, video ID, file name, split, label.
- Rep count, because it depends on recording length.

### Learned coefficients

These are standardised; a positive value pushes towards "bad". The intercept is −0.021.

| Feature | Coef |
|---|---|
| rep_duration_s_median | −0.523 |
| front_knee_angle_median | +0.516 |
| front_knee_angle_lr_diff_median | +0.490 |
| side_heel_lift_median | +0.467 |
| side_hip_below_knee_median | −0.446 |
| descent_s_median | −0.358 |
| front_hip_tilt_abs_median | −0.340 |
| side_knee_angle_median | −0.336 |
| ascent_s_median | +0.244 |
| view_side | +0.230 |
| peak_depth_median | −0.209 |
| side_hip_angle_median | +0.184 |
| front_knee_inward_lr_diff_median | −0.183 |
| front_knee_inward_max_median | −0.149 |
| visibility_mean | −0.133 |
| side_trunk_lean_median | +0.035 |

In plain words, sessions resembled the "bad" videos when the person:
- squatted faster,
- squatted shallower (larger front knee angle, less depth),
- moved the two knees more unevenly.

## Decision rules (from `squat_form_model.json` → `decision`)

The checks run in this order:

1. The view must be front or side. Otherwise: **View not supported**.
2. The session needs 3 or more counted reps and at least 80% of rep frames tracked. Otherwise: **Not enough data**.
3. Every joint feature for the view must be measured (heel lift may be missing). Otherwise: **Not enough data**.
4. The view must be in `reliable_views`, which is front only. Otherwise: **No model result for this view**.
5. If any standardised input has |z| > 4: **Uncertain**.
6. If 0.35 < P(bad) < 0.65: **Uncertain**.
7. Otherwise **Resembles good** (P < 0.5) or **Resembles bad**. The 3 largest per-feature contributions are shown, built from the measured values.

No confidence percentage is shown (see MODEL_LIMITATIONS.md).

## Files

| File | What |
|---|---|
| `models/production/squat_form_model.json` | Deployment format: imputer, scaler, coefficients, decision rules, metrics, export checks |
| `models/production/squat_form_model.onnx` | ONNX (opset 17) of the scikit-learn pipeline, verified with onnxruntime |
| `models/production/squat_form_model.joblib` | scikit-learn pipeline |
| `models/production/model_card.json` | Version, date, counts, selection reason, library version |
| `models/checkpoints/*.joblib` | Every candidate refitted on train+val, per run. Only the `20261210T034213Z` files are current; the two earlier stamps were trained before the rep-window fix |
| `frontend/src/features/squat/model/squatFormModel.json` | Copy used by the app (written by `export_model.py`) |
| `reports/ml_evaluation/` | readiness, evaluation, out-of-fold and test predictions, app-gated test |
| `reports/plots/` | comparison, confusion matrices, calibration, coefficients |

**Why JSON is used in the app instead of ONNX:** the model is one dot product.
ONNX Runtime Web would add several MB to the page for it, while the JSON port is exact (verified by the parity test).
