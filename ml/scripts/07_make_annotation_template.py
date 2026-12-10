r"""Step 7: create the rep-level manual annotation template.

Writes data/annotations/rep_annotations_template.csv with one row per counted rep
from front and side videos. The fault columns are empty: a person fills them in
after watching the rep (see data/annotations/ANNOTATION_GUIDE.md). Columns that a
view cannot show are pre-filled with "not_assessable" so nobody guesses them.

The template is never overwritten if it already exists, because it may hold
someone's review work. Use --out to write a new file instead.

  ml\.venv\Scripts\python ml/scripts/07_make_annotation_template.py
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import ANNOTATIONS, PROCESSED  # noqa: E402

FAULTS = ['knees_inward', 'insufficient_depth', 'excessive_trunk_lean', 'heel_lift', 'left_right_asymmetry']
# Which faults each view can show (matches the app's per-view rules).
ASSESSABLE = {
    'front': {'knees_inward', 'left_right_asymmetry', 'heel_lift'},
    'side': {'insufficient_depth', 'excessive_trunk_lean', 'heel_lift'},
}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=str(ANNOTATIONS / 'rep_annotations_template.csv'))
    args = ap.parse_args()
    out = Path(args.out)
    if out.exists():
        print(f'{out} already exists and may contain review work; not overwritten. Pass --out to write a new file.')
        return 1
    reps = pd.read_parquet(PROCESSED / 'reps.parquet')
    reps = reps[reps.view.isin(['front', 'side'])]
    cols = ['rep_id', 'participant_id', 'video_id', 'view', 'video_label', 'rep_index', 'start_frame', 'end_frame', 'start_ms', 'end_ms']
    t = reps[cols].copy()
    t['start_s'] = (t.start_ms / 1000).round(2)
    t['end_s'] = (t.end_ms / 1000).round(2)
    t['video_path'] = 'data/extracted/squats/' + t.view + '/' + t.video_id + '.mp4'
    t['rep_boundaries_ok'] = ''
    for f in FAULTS:
        t[f] = t.view.map(lambda v, f=f: '' if f in ASSESSABLE[v] else 'not_assessable')
    t['overall_rep_quality'] = ''
    t['reviewer'] = ''
    t['review_date'] = ''
    t['notes'] = ''
    t.drop(columns=['start_ms', 'end_ms']).to_csv(out, index=False)
    print(f'{len(t)} reps written to {out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
