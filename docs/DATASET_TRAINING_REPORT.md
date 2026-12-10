# Phase 5 dataset and training report

Generated from `reports/ml_evaluation/dataset_readiness.json` and `evaluation.json` (training run 2026-12-10, 03:42 UTC).
Full readiness report: [`reports/ml_evaluation/DATASET_READINESS_REPORT.md`](../reports/ml_evaluation/DATASET_READINESS_REPORT.md).

## Source

- Mendeley Data kgbb3yn47p, version 3, CC BY 4.0, DOI 10.17632/kgbb3yn47p.3. Squat videos only.
- 150 videos from 25 participants. Each participant has good and bad videos from front, side and diagonal views. subject_025 is not in the dataset.
- Phase 4 outputs are used read-only. The only Phase 4 change is the rep-window fix described below.

## Labels

| Level | Available? | Source |
|---|---|---|
| Video / session (good / bad) | Yes | Dataset folder and file name |
| Repetition | **No** | 0 of 1,666 reps verified; 0 of 1,071 annotation rows filled |
| Fault type (knee inward, depth, …) | **No** | Not in the dataset; annotation template prepared |

Every rep only inherits its video's label, and a "bad" video can contain good reps. So **no repetition-level classifier was trained**.
The model predicts at the session level, where real labels exist.
The manual annotation workflow (`data/annotations/rep_annotations_template.csv` and `ANNOTATION_GUIDE.md`) is ready for a later rep-level model.

## Data problems found

**Byte-identical videos (same SHA-256).** All 10 files are excluded:

| Pair | Problem |
|---|---|
| subject_015_good_side = subject_026_bad_side | Opposite labels on the same file |
| subject_023_bad_side = subject_023_good_side | Opposite labels (test split) |
| subject_003_bad_diagonal = subject_003_good_diagonal | Opposite labels (diagonal, not used anyway) |
| subject_005_bad_side (val) = subject_006_bad_side (train) | Would leak between splits |
| subject_005_good_side (val) = subject_006_good_side (train) | Would leak between splits |

A near-duplicate check found no other duplicates. It compared same-view hip-height traces with a correlation threshold of 0.97.

**Rep window mismatch (fixed).** The Python feature script included the frame that completes a rep, which the app does not.
This changed baseline-relative values such as knee inward movement and heel lift.
- I found it with the new session-level parity test.
- I fixed `ml/scripts/04_build_features.py` to use the app's [start, end) window.
- I re-ran steps 04 to 06. Rep counts and splits were unchanged.

## Session inclusion rules (same in training and in the app)

- Front or side view.
- At least 3 counted reps.
- Full-body tracking in at least 80% of rep frames.
- Not a duplicate file.

| Split | Sessions | Participants | Good | Bad | Front | Side |
|---|---|---|---|---|---|---|
| train | 47 | 16 | 26 | 21 | 26 | 21 |
| val | 11 | 3 | 5 | 6 | 6 | 5 |
| test | 13 | 4 | 6 | 7 | 7 | 6 |
| **total** | **71** | **23** | 37 | 34 | 39 | 32 |

Note on participant counts (clarified 2026-12-10): the split manifest `data/processed/splits/participants.csv` has 17 train, 4 validation and 4 test participants. The table counts only participants with at least one **included** session: subject_007 (train) is missing because all 4 of its front/side sessions had tracking below 80%, and subject_005 (validation) because its sessions were duplicates or had fewer than 3 reps. No participant changed split.

29 of 100 front/side sessions were excluded:
- 10 duplicates.
- 11 with fewer than 3 reps.
- 8 with tracking below 80%.

One train session moved below the 80% tracking line after the rep-window fix. That is why there are 47 train sessions, not 48.
The list of excluded sessions is in the readiness report.

## Splits and leakage controls

- Participant-wise 70/15/15 split from Phase 4, seed 20261209. No participant appears in two splits, and this is checked in code and in tests.
- No identifiers are model inputs: participant ID, video ID, file name and split. This is checked in code and in tests.
- Duplicates are removed. There is no augmentation, and no repeated frames or recordings are used across samples.
- Preprocessing (mean imputation and standardisation) sits inside the scikit-learn pipeline, so it is fitted only on the training rows of each fit.

## Training protocol (fixed in `training/config.py` before results were seen)

1. Candidates:
   - A rule baseline: the app's Phase 3 observation thresholds. A session is "bad" if at least 50% of its reps have an observation.
   - Logistic regression.
   - Random forest.
   - Histogram gradient boosting.
2. Fit on train, score on validation.
3. Participant-grouped cross-validation on train+val (58 sessions, 19 participants), repeated 10 times. It uses StratifiedGroupKFold with 5 folds.
4. Selection rule:
   - The best mean CV macro-F1 wins.
   - Random forest or boosting must beat logistic regression by at least 0.05 to be preferred, because logistic regression ports exactly to the browser and can be explained per feature.
5. The selected model is refitted on train+val and scored on the test split.

**Test-set note.** The test split was scored twice by the same pre-registered protocol: once before the rep-window fix (accuracy 0.69) and once after it (0.62).
The model, features and selection rule did not change between the two runs; only the data bug was fixed.
The reported numbers are from the second, corrected run.

## Commands

```powershell
ml\.venv\Scripts\python -m pip install -r ml\requirements.txt
ml\.venv\Scripts\python -m training.preprocess
ml\.venv\Scripts\python -m training.train
ml\.venv\Scripts\python -m training.export_model
ml\.venv\Scripts\python -m training.evaluate
```
