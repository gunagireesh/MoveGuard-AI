# Calibration integrity and blinding audit (2026-12-10)

Scope: the 36-movement calibration batch, before any calibration labelling.
**Not done in this audit:** no movement was labelled, no model was trained, the full 1,197-item pass was not started, `calibration_key.csv` was not opened, and git history was not rewritten.
Test labels were used only in scratch folders outside the project and the workspaces, and the scratch copies of the key were deleted.

## 1. Git-history and other exposure assessment

| Where | What is exposed | Risk to calibration blinding | Action |
|---|---|---|---|
| Git commit `63e8dc9` (reachable from every later commit) | `data/annotations/calibration/calibration_key.csv`: selection reason and dataset good/bad label for all 36 items | High, for anyone with the repository | History kept as it is (no rewrite). Annotators get **workspaces without .git**, so they cannot reach it. |
| Git commit `63e8dc9` | `calibration_queue.csv` with a `dataset_video_label` column | High | Same: not reachable from the workspaces. The column was removed in `d3dc7ab`. |
| Original video IDs, everywhere in the project | The names contain the label (`..._squat_bad_front`). The tool showed them on screen. | **High; this was a blinding gap in the tool itself** | Workspaces use neutral names (`cal_01`…, `video_01`…). The mapping is kept only in `adjudicator_only/alias_map.csv`. |
| `data/annotations/calibration_examples.csv` (main project) | Measurement extremes per fault. 17 of the 36 calibration items appear in it with "low/high". | Medium (key-derived) | Not in the workspaces. The guide now says it may be used for practice only after calibration. |
| `annotation/calibration_batch.py` with `data/processed/reps.csv` and `data/annotations/rep_queue.csv` | The key can be regenerated from these | High, for anyone with the project | Not in the workspaces. |
| `data/annotations/calibration/export/` after the report runs | The key is written there once both have finished | None before both finish | By design. |
| Project Library (claude.ai project files) | Earlier this session I shared `calibration_queue.csv` (the version **with** the dataset label column) and a screenshot showing a labelled video name | Medium, if annotators can see the project's files | **Owner action:** remove `calibration_queue.csv` and `tool_label.png` from the project Library, or make sure annotators have no access to the project. I cannot delete Library files. |
| Git remote | None configured (`git remote -v` is empty) | History exists only on this computer | None |
| Video files | Checked for embedded names: no `subject_`, `squat_good` or `squat_bad` strings inside the MP4s | None | None |

**Conclusion.** Blinding cannot rely on the main project, because the main project contains the key, the labels in video names and the tools to rebuild the key. It can rely on the separate workspaces below, as long as annotators work only inside their own workspace.

## 2. Annotator workspace isolation report

Created by `ml\.venv\Scripts\python -m annotation.calibration_workspaces create --annotators A1,A2`, outside the repository:

```
C:\Users\HP\Projects\moveguard-calibration\
  annotator_1\        A1 only (port 8766)
  annotator_2\        A2 only (port 8767)
C:\Users\HP\Projects\moveguard-adjudicator-only\
                      alias_map.csv, calibration_key.csv, workspaces.json, originals\, previous_build\ (not for annotators)
```

(Updated in the second pass, section 6: the adjudicator folder was first inside `moveguard-calibration\` and is now a separate tree.)

**Each workspace (44 files, about 102 MB) contains:**
- the tool: server, storage, validation and the page;
- 36 movements under neutral names, with participant ID, view, movement number and timestamps kept;
- 31 renamed video copies;
- this guide, with the calibration part rewritten for the workspace;
- `README.md` and `start_annotation.ps1` (fixed ID and port);
- an empty `labels/` folder.

**It contains no:**
- `.git` folder or history;
- key, or key-derived file;
- dataset label;
- measurements (peak depth is blanked);
- batch, report, practice-clip, training or test code;
- link to the adjudicator folder.

| Check | Result |
|---|---|
| `calibration_workspaces verify` scans every file in both workspaces for forbidden names and text: key, selection, dataset label, original video names, other tool names, the other annotator's ID, and extra label files | **Passed**: no forbidden content |
| A1's server reading A2's labels, and A2's reading A1's (browser test on scratch copies) | Refused (403) in both directions |
| Which items the other annotator has done | Not exposed (0 for every item) |
| Disagreement and adjudication views | Refused during calibration |
| Changing a saved label | Refused (409), so the original is kept |
| Each server's storage | Only its own `labels/` folder; the workspaces are separate, non-nested folders |
| Collecting labels back | `collect` restores the original rep and video IDs, writes to `data/annotations/calibration/labels/`, never overwrites, and records the source file's SHA-256 |
| Real label folders now | Empty: both workspaces and the main calibration folder |

**Limit.** Both workspaces sit on one Windows account. The tool keeps them apart, but the file system does not: someone signed in as the same user can open the other folder.
- For strict isolation, copy each `annotator_N` folder to that annotator's own computer or Windows account. Each folder is self-contained; it needs Python and pandas there, see `requirements.txt`.
- The `start_annotation.ps1` script uses this project's Python and falls back to `python`. The Python executable gives no access to project data.

## 3. Participant ID verification report

Canonical manifest: `data/processed/splits/participants.csv`. It lists 25 participants: **train 17, validation 4, test 4**.
- Validation and test: subject_005, 009, 013, 014, 016, 019, 021, 023.

Calibration batch participants (17): subject_001, 002, 003, 004, 006, 007, 008, 010, 011, 012, 015, 017, 018, 020, 022, 024, 026.
- **All 17 are train** in the manifest.
- No validation or test participant appears. This is checked in code by `test_calibration_batch`, which requires split == train for every item.

**Why "16" in the Phase 5 report.** Phase 5 counted only participants with at least one session that passed its inclusion rules (front/side view, at least 3 reps, at least 80% tracking, not a duplicate). Two participants had none:
- **subject_007 (train):** all 4 front/side sessions had tracking below 80% (62–74%). That leaves 16 of 17 train participants.
- **subject_005 (validation):** its sessions were byte-identical duplicates or had fewer than 3 reps. That leaves 3 of 4 validation participants.

**Fixes.** The split was not changed. I added this clarification to `docs/DATASET_TRAINING_REPORT.md`, `reports/ml_evaluation/PHASE5_FINAL_REPORT.md` and `docs/REP_ANNOTATION_WORKFLOW.md`. The archived baseline copy is untouched, and its checksums still match.

Note: 4 calibration movements come from subject_007, whose tracking was weak. That is acceptable for calibration, since the batch includes difficult cases on purpose, and it is labelled by eye, not from tracking.

## 4. Annotation form checks

Browser test on scratch copies of the workspaces:

| Requirement | Result |
|---|---|
| Movement status is chosen first | Nothing pre-selected. The form-quality and fault sections stay locked until a status is chosen. Save without a status shows "Choose the movement status first". Key `2` does nothing before then. |
| Form quality only for complete repetitions | Enabled only for "Complete repetition" (with or without adjusted start/end). |
| Complete shallow squat → Needs attention + Insufficient depth | Saved correctly on a shallow candidate (`ok`, `needs_attention`, `insufficient_depth`). A reminder appears if depth is not ticked. |
| Incomplete movements are not complete repetitions | Separate status `incomplete_rep`. Form and faults are locked, and the server refuses a form label with it (400). |
| Non-squat movements excluded from form classification | Status `not_a_rep`, same rules. It is excluded from form agreement and from training data. |
| Uncertain available | Yes, always, for complete repetitions. |

## 5. Calibration readiness

| Item | Status |
|---|---|
| Phase 5 model preserved as experimental baseline | Yes. Tag `phase5-session-baseline`; archive checksums match (20/20). |
| Batch | 36 movements (front 16, side 20; 28 counted, 4 shallow, 4 cancelled), 31 videos, 17 train participants |
| Workspaces | Created, verified clean, labels empty |
| Key | Only in `adjudicator_only/` (36 rows, SHA-256 `80b932ee…`). Not opened. |
| Guide | v1.1: status first, workspace instructions, practice clips only after calibration |
| Agreement report | Ready: `annotation.calibration_report` (form kappa, movement-status kappa, per-fault agreement and kappa, disagreement list, shallow-rule check) |
| Tests | annotation 18, training 17, ml 11, frontend 59: all pass; lint clean |
| Owner actions before starting | (1) Remove the old `calibration_queue.csv` and `tool_label.png` from the project Library, or confirm annotators can't see it. (2) Decide whether the workspaces stay on this Windows account or move to each annotator's own computer or account. (3) Give each annotator only their own folder. |

**For the later full pass:** the main tool still shows original video names, which contain the label. Before the 1,197-item pass, the same neutral-name workspace approach should be used. That needs your approval.

## 6. Final cleanup and security readiness (2026-12-10, second pass)

**What changed:**
- The workspace movement list is renamed from `calibration_queue.csv` to `data/clips.csv`, so no file in either workspace has that name.
- The adjudicator area was moved out of the annotators' folder tree, to `C:\Users\HP\Projects\moveguard-adjudicator-only\`. It is no longer a sibling inside `moveguard-calibration\`. The first build was moved, not deleted, to `previous_build\`; its alias map and key are byte-identical to the new ones.
- The two label-revealing originals I had shared in the project Library are kept in `moveguard-adjudicator-only\originals\`:
  - `calibration_queue_with_dataset_label_commit63e8dc9.csv`, exported from git;
  - `tool_label.png`.
- `verify` now checks for:
  - an **allowlist**: only the tool files, `data/clips.csv`, `data/videos/video_NN.mp4`, the annotator's own `labels/<ID>.json`, the 4 instruction files and Python bytecode may exist;
  - symbolic links and junctions;
  - adjudicator paths;
  - the MP4 box tree (titles, comments, descriptions, cover thumbnails);
  - identical movement lists and video bytes in both workspaces.
- `collect` marks each collected label file read-only.

| Requirement | Result |
|---|---|
| No `calibration_queue.csv`, `tool_label.png` or `calibration_key.csv` in either workspace | Verified (allowlist and name scan) |
| No label-revealing file names | Clips `cal_01`–`cal_36`, videos `video_01`–`video_31`; no `good`/`bad` anywhere in names or text |
| No label-revealing thumbnails, metadata or previews | No image files, `Thumbs.db` or `desktop.ini`; no NTFS alternate data streams; MP4 metadata holds only the encoder tag (`Lavf`), with no title, comment or cover image |
| No git history | No `.git`; the workspaces are outside the repository |
| No other annotator's annotations | Each `labels/` folder is empty and may only ever hold that annotator's own file |
| Same 36 movements, neutral names | `data/clips.csv` SHA-256 `0B1987C8…C694` in both; all 31 videos byte-identical between the two workspaces |
| Labels separate and locked independently | Test (scratch copies): both annotators labelled the same clip differently, and each kept their own; changing a saved label was refused (409) for each; writing under the other ID was refused (403) |
| Adjudicator files not reachable through a workspace | Separate folder tree. The tool serves only its own page files and the 31 listed videos. 11 path-traversal probes (encoded `../`, backslashes, other folders, label files) all returned 404 or 403 |

**Folders.** Each annotator gets exactly one:
- Annotator A1: `C:\Users\HP\Projects\moveguard-calibration\annotator_1`. Start `start_annotation.ps1`, then open http://127.0.0.1:8766.
- Annotator A2: `C:\Users\HP\Projects\moveguard-calibration\annotator_2`. Start `start_annotation.ps1`, then open http://127.0.0.1:8767.
- Adjudicator / project lead only: `C:\Users\HP\Projects\moveguard-adjudicator-only` (alias map, key, originals, previous build).

**Still for the owner to do:**
- Delete `calibration_queue.csv` and `tool_label.png` from the project Library; the originals are preserved as above.
- On one shared Windows login, the file system does not stop someone opening another folder. For strict separation, copy each annotator folder to that annotator's own computer or account.

**Residual risk.** The video files are byte-identical copies of the public dataset files. Someone holding the original dataset could match them by hash. Re-encoding would remove this, but it is not done, because it would change the videos the labels refer to.
