# Rep-level annotation guide (MoveGuard AI, Phase 4)

> **Superseded (2026-12-10):** use the annotation tool and `REP_ANNOTATION_GUIDE.md` instead. This spreadsheet guide and
> `rep_annotations_template.csv` are kept for reference only.

## Why this is needed

The dataset labels each **video** as Good or Bad. It does not say which reps were
faulty or what the fault was. A "bad" video can contain good reps, and the fault
shown is not named. So rep labels are **not known** until a person reviews each rep.
Until then every rep keeps `video_label` (from the dataset) and `rep_label_verified = False`.

Never fill in a label you did not see. If you cannot tell, write `unclear`.

## Files

- `rep_annotations_template.csv`: one row per counted rep (front and side videos), created by
  `ml/scripts/07_make_annotation_template.py`. Copy it to `rep_annotations_<your-name>.csv` before editing.
- Videos: `data/extracted/squats/<view>/<video_id>.mp4`. Each row gives `start_s` and `end_s` of the rep.

## How to review one rep

1. Open the video in a player that shows time (VLC: View > Advanced Controls; use `E` to step frame by frame).
2. Jump to `start_s`, play to `end_s`. Watch it at normal speed, then slowly.
3. `rep_boundaries_ok`: `yes` if the clip is one complete squat (stand, down, up, stand). If not, write `no`, explain in `notes`, and leave the faults empty.
4. For each fault column, write exactly one value:
   - `yes`: clearly visible in this rep
   - `no`: clearly not present
   - `unclear`: you cannot decide (blurry, occluded, borderline)
   - `not_assessable`: this view cannot show it (pre-filled; do not change)
5. `overall_rep_quality`: `good`, `bad` or `unclear`, your own judgement of this rep.
6. Fill `reviewer` (initials) and `review_date` (YYYY-MM-DD).

## Fault definitions (observations, not diagnoses)

| Column | View | Mark `yes` when |
|---|---|---|
| `knees_inward` | Front | One or both knees clearly travel inside the line of the foot/ankle during the descent or at the bottom. |
| `insufficient_depth` | Side | At the deepest point the hip joint stays clearly above knee height. |
| `excessive_trunk_lean` | Side | The torso tips well forward (roughly more than 45° from vertical) or the chest drops toward the knees. |
| `heel_lift` | Side (front only if clearly visible) | The heel visibly leaves the floor while the toes stay down. |
| `left_right_asymmetry` | Front | One side clearly moves differently: hips shift or tilt to one side, or one knee bends or travels differently. |

These match the observations the app measures (docs/SQUAT_ANALYSIS.md), so reviewed
labels can be compared with the measured features in `data/processed/reps.csv`.

## Quality control

- Review a few reps per video, from both Good and Bad videos.
- Ideally two people review the same 20% of reps independently, so agreement can be measured.
- Do not edit the original videos or `data/processed/` files. Only edit your copy of the CSV.
