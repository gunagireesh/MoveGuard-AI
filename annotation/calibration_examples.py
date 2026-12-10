r"""Practice clips for annotator calibration, chosen from MEASUREMENTS (not labels).

  ml\.venv\Scripts\python -m annotation.calibration_examples

For each fault, lists TRAIN-split reps where the app's own measurement is extreme in one
direction or the other, so annotators can look at clear and borderline movements before
labelling. These are suggestions to watch, not labels: the measurement can be wrong (2D
camera, landmark errors), and the annotator decides from the video. Held-out test and
validation participants are never used here.
Writes data/annotations/calibration_examples.csv.
"""
from __future__ import annotations

import sys

import pandas as pd

from .config import ANNOTATIONS, PROCESSED, QUEUE_CSV

PER_SIDE = 3
MEASURES = [
    # fault, view, measured column (from reps.csv), description
    ('knees_inward', 'front', 'knee_inward_max', 'larger left/right knee-inward movement vs standing (hip widths)'),
    ('insufficient_depth', 'side', 'max_hip_below_knee', 'hip height vs knee at the deepest point (leg lengths; >= 0 = hip at or below knee)'),
    ('trunk_lean', 'side', 'max_trunk_lean', 'largest trunk lean from vertical (degrees)'),
    ('heel_lift', 'side', 'heel_lift', 'heel rise vs standing (leg lengths)'),
    ('lr_asymmetry', 'front', 'knee_angle_lr_diff', 'left/right difference of the smallest knee angle (degrees)'),
]


def main() -> int:
    q = pd.read_csv(QUEUE_CSV)
    reps = pd.read_csv(PROCESSED / 'reps.csv')
    reps['knee_inward_max'] = reps[['max_knee_inward_left', 'max_knee_inward_right']].max(axis=1)
    counted = q[(q.detection == 'counted') & (q.split == 'train')]
    m = counted.merge(reps, left_on=['video_id', 'counter_rep_index'], right_on=['video_id', 'rep_index'], suffixes=('', '_r'))
    rows = []
    for fault, view, col, desc in MEASURES:
        d = m[(m.view == view) & m[col].notna()].sort_values(col)
        for which, part in (('low', d.head(PER_SIDE)), ('high', d.tail(PER_SIDE))):
            for r in part.itertuples():
                rows.append({'fault': fault, 'measurement': col, 'measurement_meaning': desc, 'value': round(getattr(r, col), 3),
                             'end_of_range': which, 'rep_uid': r.rep_uid, 'participant_id': r.participant_id,
                             'video_id': r.video_id, 'view': r.view, 'start_s': round(r.start_ms / 1000, 2), 'end_s': round(r.end_ms / 1000, 2)})
    out = pd.DataFrame(rows)
    out.to_csv(ANNOTATIONS / 'calibration_examples.csv', index=False)
    print(f'{len(out)} practice clips -> {ANNOTATIONS / "calibration_examples.csv"}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
