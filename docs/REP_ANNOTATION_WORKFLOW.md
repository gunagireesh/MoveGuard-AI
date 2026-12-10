# Repetition-level annotation workflow

Status on 2026-12-10: **the tool is built and tested. No real annotations exist yet: hand-labelling has not started.**
The Phase 5 session-level model stays in place as an experimental baseline (`models/baselines/session_lr_v0.1.0/`, git tag `phase5-session-baseline`).

## 1. What is in place

| Piece | File | What it does |
|---|---|---|
| Review queue | `annotation/build_queue.py` → `data/annotations/rep_queue.csv` | One row per movement in each front/side video, with participant ID, video ID, view, split, movement number, start/end time, the clip window and whether it needs a second review. Holds no labels. |
| Annotation tool | `annotation/server.py` + `annotation/static/` | Local web page at http://127.0.0.1:8765. It plays each movement as a looping clip, with frame stepping, 0.25× and 0.5× speed, and start/end correction. It records the form label, faults, notes and annotator ID. |
| Storage and validation | `annotation/store.py` | One JSON file per annotator in `data/annotations/labels/`. Invalid combinations are refused, and files are written atomically. |
| Export, agreement, report | `annotation/export.py` → `data/annotations/export/` | `rep_labels.csv` / `.json`, `disagreements.csv`, `agreement.json` (agreement and Cohen's kappa), and `ANNOTATION_REPORT.md` / `.json` |
| Practice clips | `annotation/calibration_examples.py` → `data/annotations/calibration_examples.csv` | 30 train-split reps with extreme measurements, 6 per fault, for calibration. These are not labels. |
| Calibration batch | `annotation/calibration_batch.py` → `data/annotations/calibration/` | 36 fixed train-split movements (front 16, side 20; 28 counted, 4 shallow, 4 cancelled; 31 videos, 17 participants). Every annotator labels all of them blind, in a separate labels folder. The selection key is written by `calibration_report` only after both annotators finish. |
| Progress report | `annotation/progress.py` → `PROGRESS_REPORT.md`, `progress.json` | Completed, pending and uncertain items overall, by view, split and detector type, and per annotator |
| Schema export | `annotation/schema.py` → `data/annotations/schema/` | Label schema JSON and a version-stamped copy of the guide. A draft now; `--agreed --agreed-by` after calibration. |
| Guide | `data/annotations/REP_ANNOTATION_GUIDE.md` | Rules, definitions, examples, second review and resolution |
| Tests | `annotation/tests/test_annotation.py` | 12 tests: queue, validation, storage, statuses, agreement, export fields, server (blind review, path safety) |

The tool binds to 127.0.0.1 only. It serves only the queued videos and never sends the dataset's good/bad label to the page.

## 2. How to run it (Windows PowerShell, project root)

```powershell
ml\.venv\Scripts\python -m annotation.build_queue
```
```powershell
ml\.venv\Scripts\python -m annotation.server
```

Then open http://127.0.0.1:8765, type your annotator ID (for example your initials) and start labelling.

When labelling is done, export and build the report:

```powershell
ml\.venv\Scripts\python -m annotation.export
```

Re-running `build_queue` never touches label files. Re-running `export` only rewrites `data/annotations/export/`.

## 3. Label scheme

| Item | Values |
|---|---|
| Clip | `ok`, `adjusted` (complete repetition, with start/end in ms when adjusted), `incomplete_rep` (squat started but no full cycle), `not_a_rep` (no squat attempted). A complete shallow rep is `ok`/`adjusted` + `insufficient_depth`. |
| Form | `good`, `needs_attention`, `uncertain` |
| Faults, any number | `knees_inward`, `insufficient_depth`, `trunk_lean`, `heel_lift`, `lr_asymmetry`, `no_observed_fault` (exclusive) |
| Review pass | `primary`, `second`, `adjudication` |

**Export record (`rep_labels.csv`).** Each record has:
- rep_uid, participant_id, video_id, view, split, rep_number, detection;
- start_ms and end_ms (the annotator's correction if there is one);
- boundary, form_label, fault_labels (separated by `;`);
- annotator_ids, adjudicator_id, review_status, second_review_planned, disagreement_fields, annotation_notes.

**`review_status` values:**
- `unlabelled`
- `single_annotation`: a final label from one annotator, for items with no second review planned.
- `awaiting_second_review`: no final label yet.
- `agreed`
- `disagreement`: no final label.
- `resolved`

## 4. Current numbers (from the files, 2026-12-10)

| | Value |
|---|---|
| Front/side videos in the queue | 92: 100 minus 8 duplicate files. The 2 diagonal duplicates are not in scope. |
| Movements to review | 1,197: 957 counted reps, 71 shallow candidates, 169 cancelled candidates |
| By view | front 664, side 533 |
| By split | train 844 (17 participants), val 195 (4), test 158 (4) |
| Marked for second review | 340: all 158 test items, plus 182 train/val items from 13 videos |
| Videos reviewed | 0 |
| Repetitions labelled | **0** |
| Uncertain, category counts, faults, disagreements | 0. Nothing is labelled yet. |

The live version of these numbers is always `data/annotations/export/ANNOTATION_REPORT.md`. Re-run the export after labelling.

## 4b. Calibration stage (approved 2026-12-10)

**Safeguards** (each one is covered by tests in `annotation/tests/test_annotation.py`):

| Requirement | How it is enforced |
|---|---|
| Annotators cannot see each other's labels | Each annotator starts their own session with `--calibration-annotator <ID>`. The server refuses other IDs (403), switches off the disagreement and adjudication views, and does not say which items others have done. |
| Key hidden until both finish | The batch file holds no key and no dataset label. `calibration_report` writes `calibration_key.csv` only when both annotators have labelled all 36 items. An earlier commit (63e8dc9) contained the key, so do not look in the git history. |
| Originals cannot be overwritten | In a blind session a saved label is locked (409 on change). Each annotator has their own file. |
| Movement status separate from form | Step 1 "Movement status" (complete / complete with adjusted start-end / incomplete / not a squat) is a separate field from Step 2 "Form quality". |
| Complete shallow rep = insufficient depth | Guide rule. The tool shows a reminder for complete reps from shallow candidates without that fault (it never ticks anything). The report lists any such cases. |
| Incomplete vs non-squat | Separate choices: `incomplete_rep` and `not_a_rep`. |
| Uncertain allowed | `uncertain` form label, and no fault is ever required. |
| Accurate progress | `annotation.progress` and the report's completion line, counted from the saved files only. |

**Steps** (updated after the integrity audit, `docs/CALIBRATION_AUDIT.md`)

1. Workspaces (done 2026-12-10): `ml\.venv\Scripts\python -m annotation.calibration_workspaces create --annotators A1,A2` makes `..\moveguard-calibration\annotator_1` and `annotator_2`, and the separate adjudicator folder `..\moveguard-adjudicator-only\`, all outside the repository. Check them with `... verify`.
2. Give each annotator **only their own workspace**, ideally on their own computer or Windows account. They run `start_annotation.ps1` and label all 36 (A1 on port 8766, A2 on 8767).
3. When both have finished: `ml\.venv\Scripts\python -m annotation.calibration_workspaces collect`. This copies the labels into `data/annotations/calibration/labels/` with the original IDs and never overwrites.
4. `ml\.venv\Scripts\python -m annotation.calibration_report --annotators A1,A2` gives Cohen's kappa for form and movement status, per-fault agreement, the disagreement list and the shallow-rule check. Progress: `annotation.progress` with the calibration `--queue/--labels-dir`.
5. Only then the adjudicator opens `..\moveguard-adjudicator-only\calibration_key.csv`. Review the results, update the guide, then freeze it with `ml\.venv\Scripts\python -m annotation.schema --agreed --version 1.0 --agreed-by "A1,A2"`.
6. The main 1,197-item pass starts only after the owner has reviewed the calibration results, using neutral-name workspaces as well (the original video names contain the dataset label).

## 5. Remaining manual work

1. **Two annotators.** Pick them and give each a fixed ID. Read the guide together.
2. **Calibration (about 1 hour).** Both label the 30 practice clips separately, compare, and agree on borderline cases. Update the guide if a rule was unclear.
3. **First pass.** Label all 1,197 movements. At roughly 20 to 30 seconds per item, that is about 7 to 10 hours of focused work.
4. **Second pass (blind).** The second annotator labels the 340 marked items, about 2 to 3 hours.
5. **Resolve disagreements** with a third person or both annotators together, then run the export.
6. **Review the report.** Check the class balance per fault and per view before any training. Faults with very few examples may need more data.

## 6. Plan for the next model (no training yet)

- **Same participant-wise splits as Phase 4** (seed 20261209, manifest `data/processed/splits/participants.csv`; the Phase 5 report's "16 train participants" counts only participants with an included session, see `docs/CALIBRATION_AUDIT.md`):
  - train: 17 participants;
  - validation: 4 participants;
  - test: 4 participants (subject_013, subject_016, subject_019, subject_023).

  All movements of one participant stay in one split. Duplicate videos stay excluded.
- **Training data.** Only items with a trustworthy final label: status `single_annotation`, `agreed` or `resolved`, and clip not `incomplete_rep` / `not_a_rep`.
  - `uncertain` items are kept out of the training targets and reported separately.
- **Test participants are locked:**
  - Their labels are not used for feature choice, threshold tuning, model selection or calibration.
  - They are scored once, after the model is fixed. That is why all their items are double-reviewed.
- **Model selection** uses participant-grouped CV on train+val, as in Phase 5.
- **Targets to compare.** Rep form (good vs needs attention) and one yes/no target per fault. A fault is trained only for the view that can show it, and only with enough examples.
- **Baselines to beat:**
  - the Phase 5 session-level model (accuracy 0.62 on the same 4 test participants);
  - the app's Phase 3 rules.

  The session baseline stays in the app until a new model has been evaluated this way and you approve it.
- **Stop point.** No retraining until you approve the annotation results.
