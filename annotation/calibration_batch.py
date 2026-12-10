r"""Calibration batch: one fixed set of movements that EVERY annotator labels independently.

  ml\.venv\Scripts\python -m annotation.calibration_batch                  (build the batch)
  ml\.venv\Scripts\python -m annotation.server --queue data/annotations/calibration/calibration_queue.csv ^
      --labels-dir data/annotations/calibration/labels --port 8766         (label it)
  ml\.venv\Scripts\python -m annotation.export --queue data/annotations/calibration/calibration_queue.csv ^
      --labels-dir data/annotations/calibration/labels --out-dir data/annotations/calibration/export

Selection uses only TRAIN-split participants (validation and test stay untouched) and is
deterministic (seeded hash, no randomness at run time). It mixes front and side views and:
  - per fault, one movement with a low, a middle (borderline) and two with a high app measurement;
  - shallow and cancelled detector candidates (complete shallow rep vs incomplete / non-squat);
  - ordinary counted reps from both "good" and "bad" dataset videos.
At most 2 movements per video. The selection reasons (the "key") are NOT written here: the key is
produced only by annotation.calibration_report, and only once every annotator has labelled every
item. The tool never shows it (nor the dataset label). The batch holds
NO labels. Calibration labels live in calibration/labels/, apart from the main labels, and are
not used for training.
"""
from __future__ import annotations

import hashlib
import sys

import pandas as pd

from .config import ANNOTATIONS, PROCESSED, QUEUE_CSV, SEED

CAL_DIR = ANNOTATIONS / 'calibration'
CAL_QUEUE = CAL_DIR / 'calibration_queue.csv'
CAL_EXPORT = CAL_DIR / 'export'
CAL_KEY = CAL_EXPORT / 'calibration_key.csv'   # written by calibration_report after both submissions
MAX_PER_VIDEO = 2

MEASURES = [  # fault, view, measurement
    ('knees_inward', 'front', 'knee_inward_max'),
    ('lr_asymmetry', 'front', 'knee_angle_lr_diff'),
    ('insufficient_depth', 'side', 'max_hip_below_knee'),
    ('trunk_lean', 'side', 'max_trunk_lean'),
    ('heel_lift', 'side', 'heel_lift'),
]


def h(uid: str) -> str:
    return hashlib.sha256(f'{SEED}:calibration:{uid}'.encode()).hexdigest()


def build() -> tuple[pd.DataFrame, pd.DataFrame]:
    q = pd.read_csv(QUEUE_CSV)
    train = q[q.split == 'train'].copy()
    train['h'] = train.rep_uid.map(h)
    reps = pd.read_csv(PROCESSED / 'reps.csv')
    reps['knee_inward_max'] = reps[['max_knee_inward_left', 'max_knee_inward_right']].max(axis=1)
    cols = [m[2] for m in MEASURES]
    counted = train[train.detection == 'counted'].merge(
        reps[['video_id', 'rep_index', *cols]], left_on=['video_id', 'counter_rep_index'], right_on=['video_id', 'rep_index'])

    picked: dict[str, str] = {}
    per_video: dict[str, int] = {}

    def take(df: pd.DataFrame, n: int, reason: str):
        got = 0
        for r in df.itertuples():
            if got == n:
                break
            if r.rep_uid in picked or per_video.get(r.video_id, 0) >= MAX_PER_VIDEO:
                continue
            picked[r.rep_uid] = reason
            per_video[r.video_id] = per_video.get(r.video_id, 0) + 1
            got += 1

    for fault, view, col in MEASURES:
        d = counted[(counted.view == view) & counted[col].notna()].sort_values([col, 'h'])
        take(d, 1, f'{fault}: low {col}')
        mid = d.iloc[(d[col] - d[col].median()).abs().argsort()]
        take(mid, 1, f'{fault}: middle {col} (borderline)')
        take(d.iloc[::-1], 2, f'{fault}: high {col}')
    for det in ('shallow', 'cancelled'):
        for view in ('front', 'side'):
            take(train[(train.detection == det) & (train.view == view)].sort_values('h'), 2, f'{det} detector candidate')
    for lab in ('good', 'bad'):
        for view in ('front', 'side'):
            take(counted[(counted.dataset_video_label == lab) & (counted.view == view)].sort_values('h'), 2,
                 f'ordinary counted rep ({lab} video)')

    batch = q[q.rep_uid.isin(picked)].copy()
    batch['second_review'] = True          # every annotator labels every item; export then measures agreement
    key = batch[['rep_uid', 'participant_id', 'video_id', 'view', 'rep_number', 'detection', 'start_ms', 'end_ms']].copy()
    key['selection_reason'] = key.rep_uid.map(picked)
    key['dataset_video_label'] = batch.dataset_video_label
    # the dataset's good/bad video label stays out of the annotators' file (it is only in the key)
    return batch.drop(columns=['dataset_video_label']).reset_index(drop=True), key.reset_index(drop=True)


def main() -> int:
    batch, key = build()
    CAL_DIR.mkdir(parents=True, exist_ok=True)
    (CAL_DIR / 'labels').mkdir(exist_ok=True)
    batch.to_csv(CAL_QUEUE, index=False)
    print(f'{len(batch)} movements, {batch.video_id.nunique()} videos, {batch.participant_id.nunique()} participants')
    print(batch.groupby(['view', 'detection']).size().to_string())
    return 0


if __name__ == '__main__':
    sys.exit(main())
