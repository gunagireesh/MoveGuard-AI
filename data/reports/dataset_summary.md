# Dataset summary (bodyweight squat subset)

Generated 2026-12-10 09:11 by ml/scripts/05_quality_report.py from the actual files.

Source: A Multi-View Raw Video Dataset of Seven Fitness Exercises with Good/Bad Form Labels, Mendeley Data V3, doi:10.17632/kgbb3yn47p.3, CC BY 4.0.

- Squat videos: **150** (515.1 MB), from **25** participants.
- Participant IDs in the squat subset: subject_001 to subject_026; missing: subject_025.
- Full archive: 1106 entries; only the squat folder was extracted.
- Total video duration: 74.1 minutes; frame rates seen: [15.0].
- Resolutions seen: [(348, 624), (358, 636), (540, 960), (810, 1440)].

## Videos by view and label (video-level labels from the dataset)

| view | bad | good |
|---|---|---|
| diagonal | 25 | 25 |
| front | 25 | 25 |
| side | 25 | 25 |

## Participants missing a label/view combination

Every participant has all six label/view combinations.

## Counted reps (Phase 3 rep counter, ported to Python)

| view | bad | good |
|---|---|---|
| diagonal | 297 | 298 |
| front | 256 | 299 |
| side | 266 | 250 |

Total counted reps: **1666**. Rep labels are inherited from the video and are **not verified** (rep_label_verified = False).
