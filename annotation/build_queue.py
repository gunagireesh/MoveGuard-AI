r"""Step 1: build the list of repetitions to review (data/annotations/rep_queue.csv).

  ml\.venv\Scripts\python -m annotation.build_queue          (from the project root)

Every front/side video's movements become review items:
  - reps counted by the app's rep counter (data/processed/reps.csv), and
  - movements the counter did NOT count (data/processed/rep_events.csv: too shallow, or
    cancelled because tracking was lost or the movement was too fast/slow). Shallow ones are
    likely candidates for "insufficient depth", so they must be reviewed too.
Start/end come from the landmark timestamps (= video time). Byte-identical duplicate videos are
left out (only their file is duplicated; which participant they belong to is not knowable).

The queue holds no labels. Re-running it never touches the annotators' label files.
"""
from __future__ import annotations

import hashlib
import sys

import pandas as pd

from .config import (CLIP_PADDING_MS, EXTRACTED, METADATA, PROCESSED, QUEUE_CSV, SECOND_REVIEW_SHARE, SEED, SPLITS,
                     VIEWS)


def _second_review(video_id: str, split: str) -> bool:
    if split == 'test':
        return True
    h = int(hashlib.sha256(f'{SEED}:{video_id}'.encode()).hexdigest()[:8], 16)
    return h / 0xFFFFFFFF < SECOND_REVIEW_SHARE


def build() -> tuple[pd.DataFrame, list[str]]:
    videos = pd.read_csv(METADATA / 'videos.csv')
    parts = pd.read_csv(SPLITS / 'participants.csv')
    videos = videos.merge(parts, on='participant_id', how='left')
    dup = videos[videos.sha256.duplicated(keep=False)].video_id.tolist()
    vids = videos[videos.view.isin(VIEWS) & ~videos.video_id.isin(dup)].set_index('video_id')

    reps = pd.read_csv(PROCESSED / 'reps.csv')
    reps = reps[reps.video_id.isin(vids.index)]
    events = pd.read_csv(PROCESSED / 'rep_events.csv')
    events = events[events.video_id.isin(vids.index) & events.type.isin(['shallow', 'cancelled'])]

    rows = []
    for r in reps.itertuples():
        rows.append({'video_id': r.video_id, 'detection': 'counted', 'counter_rep_index': int(r.rep_index),
                     'start_ms': float(r.start_ms), 'end_ms': float(r.end_ms), 'peak_depth': float(r.peak_depth),
                     'detection_note': ''})
    for e in events.itertuples():
        rows.append({'video_id': e.video_id, 'detection': e.type, 'counter_rep_index': None,
                     'start_ms': float(e.start_ms), 'end_ms': float(e.end_ms),
                     'peak_depth': float(e.peak_depth) if pd.notna(e.peak_depth) else None,
                     'detection_note': e.reason if isinstance(e.reason, str) else ''})
    q = pd.DataFrame(rows).sort_values(['video_id', 'start_ms']).reset_index(drop=True)
    # rep_number: order of the movement in its video (all detection types), 1-based
    q['counter_rep_index'] = q.counter_rep_index.astype('Int64')
    q['rep_number'] = q.groupby('video_id').cumcount() + 1
    q['rep_uid'] = q.video_id + '_m' + q.rep_number.map('{:02d}'.format)
    v = vids.loc[q.video_id]
    q['participant_id'] = v.participant_id.to_numpy()
    q['view'] = v.view.to_numpy()
    q['split'] = v.split.to_numpy()
    q['dataset_video_label'] = v.label.to_numpy()  # never shown in the tool (avoids biasing the annotator)
    q['fps'] = v.fps.to_numpy()
    q['video_duration_ms'] = (v.duration_s.to_numpy() * 1000).round()
    q['video_path'] = [str((EXTRACTED / vw / f'{vid}.mp4').relative_to(EXTRACTED.parents[2])).replace('\\', '/')
                       for vid, vw in zip(q.video_id, q.view)]
    q['clip_start_ms'] = (q.start_ms - CLIP_PADDING_MS).clip(lower=0)
    q['clip_end_ms'] = q[['end_ms', 'video_duration_ms']].assign(e=lambda d: d.end_ms + CLIP_PADDING_MS).e.clip(upper=q.video_duration_ms)
    q['second_review'] = [_second_review(vid, s) for vid, s in zip(q.video_id, q.split)]
    cols = ['rep_uid', 'participant_id', 'video_id', 'view', 'split', 'rep_number', 'detection', 'counter_rep_index',
            'detection_note', 'start_ms', 'end_ms', 'clip_start_ms', 'clip_end_ms', 'peak_depth', 'fps',
            'second_review', 'dataset_video_label', 'video_path']
    return q[cols], dup


def main() -> int:
    q, dup = build()
    QUEUE_CSV.parent.mkdir(parents=True, exist_ok=True)
    q.to_csv(QUEUE_CSV, index=False)
    print(f'{len(q)} movements in {q.video_id.nunique()} videos -> {QUEUE_CSV}')
    print(q.groupby(['view', 'detection']).size().to_string())
    print(f"second review: {int(q.second_review.sum())} movements ({q[q.second_review].video_id.nunique()} videos)")
    print('left out (duplicate files):', ', '.join(sorted(d for d in dup if any(v in d for v in VIEWS))))
    missing = [p for p in q.video_path.unique() if not (EXTRACTED.parents[2] / p).exists()]
    if missing:
        print(f'WARNING: {len(missing)} video files are missing locally, e.g. {missing[0]}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
