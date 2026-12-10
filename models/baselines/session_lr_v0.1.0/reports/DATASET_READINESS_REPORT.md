# Phase 5 dataset readiness report

Generated 2026-12-10T03:41:44+00:00 by `training/preprocess.py` from the Phase 4 files (read-only).

## Verdict

- **Repetition-level labels: NOT available.** 0 of 1666 reps are verified; 0 of 1071 rows in `data/annotations/rep_annotations_template.csv` are filled. Every rep only inherits its video's Good/Bad label, and a "bad" video can contain good reps, so **no repetition-level classifier is trained.**
- **Session (video)-level labels: available** from the dataset itself (video (dataset filename/folder)). After exclusions, 71 front/side sessions remain. This is small, so the model is evaluated with participant-grouped cross-validation plus one held-out test, and no claim of general accuracy is made.
- Participant IDs are preserved in every table; splits are participant-wise with no participant in more than one split.

## Counts

- Videos: 150 (diagonal 50, front 50, side 50); participants: 25.
- Counted reps: 1666 (all views). Front/side reps by view and video label:
  - front / bad: 256
  - front / good: 299
  - side / bad: 266
  - side / good: 250

Included sessions by split:

| split | sessions | participants | good | bad | front | side |
|---|---|---|---|---|---|---|
| train | 47 | 16 | 26 | 21 | 26 | 21 |
| val | 11 | 3 | 5 | 6 | 6 | 5 |
| test | 13 | 4 | 6 | 7 | 7 | 6 |

## Duplicate videos (leakage and contradictory labels)

Byte-identical files (same SHA-256) found in the public dataset. All copies are excluded from training and evaluation:

- subject_015_squat_good_side = subject_026_squat_bad_side (conflicting labels)
- subject_005_squat_bad_side = subject_006_squat_bad_side (crosses splits)
- subject_003_squat_bad_diagonal = subject_003_squat_good_diagonal (conflicting labels)
- subject_023_squat_bad_side = subject_023_squat_good_side (conflicting labels)
- subject_005_squat_good_side = subject_006_squat_good_side (crosses splits)

Near-duplicate check (same-view hip-height traces with correlation > 0.97): none found.

## Excluded sessions

- subject_001_squat_bad_side (train, bad): fewer than 3 counted reps (0)
- subject_001_squat_good_side (train, good): fewer than 3 counted reps (0)
- subject_002_squat_bad_front (train, bad): fewer than 3 counted reps (0)
- subject_002_squat_bad_side (train, bad): fewer than 3 counted reps (0)
- subject_003_squat_good_side (train, good): tracking below 80% of rep frames (68%)
- subject_005_squat_bad_front (val, bad): fewer than 3 counted reps (0)
- subject_005_squat_bad_side (val, bad): duplicate file (byte-identical to another video)
- subject_005_squat_good_front (val, good): fewer than 3 counted reps (1)
- subject_005_squat_good_side (val, good): duplicate file (byte-identical to another video)
- subject_006_squat_bad_side (train, bad): duplicate file (byte-identical to another video)
- subject_006_squat_good_side (train, good): duplicate file (byte-identical to another video)
- subject_007_squat_bad_front (train, bad): tracking below 80% of rep frames (63%)
- subject_007_squat_bad_side (train, bad): tracking below 80% of rep frames (62%)
- subject_007_squat_good_front (train, good): tracking below 80% of rep frames (74%)
- subject_007_squat_good_side (train, good): tracking below 80% of rep frames (72%)
- subject_010_squat_bad_front (train, bad): tracking below 80% of rep frames (64%)
- subject_012_squat_good_side (train, good): fewer than 3 counted reps (2)
- subject_015_squat_bad_front (train, bad): fewer than 3 counted reps (2)
- subject_015_squat_good_side (train, good): duplicate file (byte-identical to another video)
- subject_018_squat_bad_front (train, bad): tracking below 80% of rep frames (79%)
- subject_019_squat_good_front (test, good): fewer than 3 counted reps (1)
- subject_021_squat_good_side (val, good): fewer than 3 counted reps (0)
- subject_022_squat_bad_front (train, bad): fewer than 3 counted reps (1)
- subject_023_squat_bad_side (test, bad): duplicate file (byte-identical to another video)
- subject_023_squat_good_side (test, good): duplicate file (byte-identical to another video)
- subject_024_squat_bad_front (train, bad): tracking below 80% of rep frames (74%)
- subject_024_squat_bad_side (train, bad): tracking below 80% of rep frames (74%)
- subject_026_squat_bad_side (train, bad): duplicate file (byte-identical to another video)
- subject_026_squat_good_side (train, good): fewer than 3 counted reps (2)

## Missing values

Per-rep missing shares follow the app's per-view rules (front view measures no trunk/hip-angle/heel values; side view measures only the near side; heel values need clear foot landmarks):

- front: near_side 100%, min_hip_angle_left 100%, min_hip_angle_right 100%, max_trunk_lean 100%, max_hip_below_knee 100%, heel_lift 100%, toe_shift 100%
- side: min_knee_angle_left 11%, min_knee_angle_right 89%, min_hip_angle_left 11%, min_hip_angle_right 89%, max_knee_inward_left 100%, max_knee_inward_right 100%, knee_inward_lr_diff 100%, knee_angle_lr_diff 100%, max_hip_tilt_change 100%, heel_lift 10%, toe_shift 10%

Missing session features among included sessions, counted only within the view each feature belongs to: side_heel_lift_median: 2 of 32 side sessions.

## Annotation workflow for repetition labels (not done; needed for a rep-level model)

- Template: `data/annotations/rep_annotations_template.csv` (one row per front/side rep, with video file and frame range).
- Guide: `data/annotations/ANNOTATION_GUIDE.md`. Two reviewers per rep are recommended; only agreed labels should be used.
- Until it is filled, the model works at the session level only.
