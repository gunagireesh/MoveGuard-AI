# Phase 4: dataset preparation

Data only. No model is trained in Phase 4, and Adaption is not used.

## Source

- **Dataset:** A Multi-View Raw Video Dataset of Seven Fitness Exercises with Good/Bad Form Labels
- **Publisher:** Mendeley Data, **version 3** (published 2026-08-10), DOI [10.17632/kgbb3yn47p.3](https://data.mendeley.com/datasets/kgbb3yn47p/3)
- **Licence:** CC BY 4.0. Credit the authors and say what was changed. We took only the squat videos, left them unmodified, and derived landmarks and features from them.
- **Files on the page:** three ZIPs with the same videos arranged three ways (Subject-wise, Exercise-wise, Exercise Quality-wise), each about 3.1 GB, plus README.md.
- **Naming:** `subject_<ID>_<exercise>_<good|bad>_<front|side|diagonal>.mp4`. The label is per video.

## What we downloaded and why

Only the bodyweight squat videos from `Dataset Exercise-wise.zip`. `ml/scripts/01_download_squats.py`
reads the archive's file list with HTTP Range requests and downloads only the squat entries
(about 0.5 GB instead of 3.1 GB). Each video is checked against the CRC-32 and size stored in the
archive, so it is byte-identical to the original. The published SHA-256 covers the whole archive,
so it cannot be checked without downloading all 3.1 GB. `data/raw/archive_listing.csv` lists every
entry of the full archive for traceability.

## Folder layout (not committed to Git)

```
data/
  raw/                         original archive paths, unmodified, + README_dataset.md, archive_listing.csv, download_log.json
  extracted/squats/front|side|diagonal/   copies of the originals, grouped by view (same filenames)
  metadata/videos.csv          one row per video: participant, label, view, paths, sha256, fps, frames, size
  metadata/dataset_info.json   source, version, licence, citation
  annotations/                 ANNOTATION_GUIDE.md, rep_annotations_template.csv
  processed/landmarks/         <video_id>.parquet, 33 landmarks per frame
  processed/frame_features.parquet, reps.csv, reps.parquet, rep_events.csv
  processed/splits/            participant-wise train / val / test
  reports/                     dataset_summary.md, data_quality_report.md, video_quality.csv, landmark_missing.csv
```

## Landmark extraction (step 3)

MediaPipe Pose Landmarker in Python (`mediapipe==1.3.0`, the same release as `@mediapipe/tasks-vision` 1.3.0
in the app), the **same model file** as the app (`frontend/public/models/pose_landmarker_lite.task`), VIDEO mode,
one person, confidences 0.5 (as in the app). Each frame gets `participant_id, video_id, view, label, frame,
timestamp_ms (= frame × 1000 / fps), width, height, detected` and `lmNN_x, lmNN_y, lmNN_z, lmNN_vis` for all 33 landmarks.
x and y are normalised (0–1), z is MediaPipe's relative depth, and vis is the visibility score. Frames without a person keep `detected = False` and empty values.

## Features (step 4): same maths as the app

`ml/scripts/squat_features.py` is a line-by-line port of `frontend/src/features/squat/` and the full-body
check in `features/pose/landmarks.ts`. The formulas are in `docs/SQUAT_ANALYSIS.md`. The thresholds are copied,
and the unit tests in `ml/tests/` check the same cases as the TypeScript tests.

| Feature (reps.csv) | Formula | Views |
|---|---|---|
| `min_knee_angle_left/right` | smallest smoothed angle(hip, knee, ankle) in the rep, pixels | front: both, 2D front-plane; side: near side only |
| `min_hip_angle_left/right` | smallest angle(shoulder, hip, knee) | side, near side |
| `max_trunk_lean` | largest atan2(\|Δx\|, −Δy) of hip→shoulder | side |
| `peak_depth` | 1 − hipHeight / standingHipHeight at the deepest point | all |
| `max_hip_below_knee` | max (hip.y − knee.y) / leg length; ≥ 0 = hip at or below knee | side |
| `max_knee_inward_left/right` | max change vs standing of (\|ankle.x − mid.x\| − \|knee.x − mid.x\|) / hip width | front |
| `knee_inward_lr_diff`, `knee_angle_lr_diff` | \|left − right\| | front |
| `max_hip_tilt_change` | largest change vs standing of (left hip y − right hip y) / leg length | front |
| `heel_lift`, `toe_shift` | heel rise and toe movement vs standing, in leg lengths, only if heel and toe visibility ≥ 0.75 in ≥ 70% of frames | side |
| `rep_duration_ms`, `descent_ms`, `ascent_ms` | start → deepest point → back to standing | all |
| `usable_frame_share`, `key_visibility_mean` | share of frames passing the view check; mean visibility of 13 key landmarks | all |

Measurements a view cannot support are left empty (NaN), as the app does. **Diagonal** videos: the app has no
diagonal mode, so only rep timing, depth and visibility are computed. Their raw landmarks are kept for later use.

Every rep row keeps `participant_id`, `video_id`, `view`, `start_frame`, `end_frame` and the times, so it traces back to the original video.

## Labels

- `video_label` (good/bad) comes from the dataset, at the video level.
- `rep_label_verified` is False for every rep. No rep-level fault labels exist until people review reps by following
  `data/annotations/ANNOTATION_GUIDE.md`. Nothing was inferred or invented.

## Splits (step 6)

Participants are assigned at random (fixed seed 20261209) to train / val / test in a 70 / 15 / 15 split by participant.
Each participant is in exactly one split, and the script checks for overlap.

## Results

The numbers come from the scripts. See `data/reports/dataset_summary.md`, `data/reports/data_quality_report.md`
and `data/processed/splits/split_report.md`.
