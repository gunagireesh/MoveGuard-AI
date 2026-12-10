# Data quality report

Generated 2026-12-10 09:11 by ml/scripts/05_quality_report.py.

- Videos checked: 150. Decodable: 150. Landmarks extracted: 150.
- Frames processed: 66,703; frames with a person: 65,006.
- Front and side videos usable for training: 92 of 100.
- Diagonal videos (50) are kept with landmarks but marked not usable, because the app only analyses front and side views.

Usable means: decodes, a person found in at least 80% of frames, the view's full-body check passes in at least 50% of frames, and at least one rep was counted.

## Front/side videos not usable, and why

| video_id | detected_share | usable_share | reps_counted | problems |
|---|---|---|---|---|
| subject_001_squat_bad_side | 0.804 | 0.421 | 0 | full-body check passed in only 42% of frames; no squat rep counted |
| subject_001_squat_good_side | 0.691 | 0.23 | 0 | person found in only 69% of frames; full-body check passed in only 23% of frames; no squat rep counted |
| subject_002_squat_bad_front | 1.0 | 0.626 | 0 | no squat rep counted |
| subject_002_squat_bad_side | 0.927 | 0.317 | 0 | full-body check passed in only 32% of frames; no squat rep counted |
| subject_005_squat_bad_front | 0.919 | 0.396 | 0 | full-body check passed in only 40% of frames; no squat rep counted |
| subject_021_squat_good_side | 1.0 | 1.0 | 0 | no squat rep counted |
| subject_022_squat_bad_front | 0.842 | 0.214 | 1 | full-body check passed in only 21% of frames |
| subject_026_squat_good_side | 0.577 | 0.362 | 2 | person found in only 58% of frames; full-body check passed in only 36% of frames |

## Most often missing key landmarks (share of frames with visibility < 0.5, mean over videos)

| view | nose | left_shoulder | right_shoulder | left_hip | right_hip | left_knee | right_knee | left_ankle | right_ankle | left_heel | right_heel | left_toe | right_toe |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| diagonal | 0.024 | 0.024 | 0.024 | 0.024 | 0.024 | 0.029 | 0.065 | 0.037 | 0.058 | 0.038 | 0.054 | 0.033 | 0.042 |
| front | 0.014 | 0.014 | 0.014 | 0.014 | 0.014 | 0.018 | 0.02 | 0.027 | 0.036 | 0.046 | 0.051 | 0.028 | 0.038 |
| side | 0.036 | 0.036 | 0.036 | 0.036 | 0.036 | 0.127 | 0.861 | 0.119 | 0.78 | 0.061 | 0.506 | 0.06 | 0.404 |

In side view the far-side points are expected to be hidden; only the near side is used.

## Label caveats

- Good/Bad labels are per video, from the dataset filenames. The dataset does not say which reps are faulty or which fault was shown.
- No rep-level fault labels were created. Use data/annotations/ to review reps by hand.

## Distribution checks

- Labels: {'bad': 75, 'good': 75}.
- Views: {'diagonal': 50, 'front': 50, 'side': 50}.
- Videos per participant: min 6, max 6.

- Counted reps per participant: min 38, max 105.
- Counted reps by label: {'good': 847, 'bad': 819}.
