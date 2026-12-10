r"""Writes a parity fixture from REAL extracted landmarks, so the TypeScript app code and the
Python port can be checked against each other (frontend/parity/parity.test.ts).

  ml\.venv\Scripts\python ml\tests\make_parity_fixture.py
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'ml' / 'scripts'))
from squat_features import RepCounter, measure_frame  # noqa: E402
sys.path.insert(0, str(ROOT))
from training.config import FEATURE_NAMES  # noqa: E402
from training.features import reps_by_video  # noqa: E402
from training.predict import load_model  # noqa: E402

# Phase 4 cases (front, training split) plus Phase 5 cases from the held-out TEST participants (front and side).
CASES = [('subject_001_squat_bad_front', 'front'), ('subject_003_squat_bad_front', 'front'),
         ('subject_016_squat_good_front', 'front'), ('subject_016_squat_bad_side', 'side')]


def clean(v):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else round(float(v), 6)


def main():
    reps_all = pd.read_csv(ROOT / 'data' / 'processed' / 'reps.csv')
    model = load_model()
    out = {'note': 'Derived from the Mendeley squat dataset (CC BY 4.0, doi:10.17632/kgbb3yn47p.3). Test data only.', 'cases': []}
    for vid, view in CASES:
        lm = pd.read_parquet(ROOT / 'data' / 'processed' / 'landmarks' / f'{vid}.parquet')
        frames, expected = [], []
        counter = RepCounter()
        near = None
        for r in lm.itertuples(index=False):
            arr = [[getattr(r, f'lm{i:02d}_{k}') for k in ('x', 'y', 'z', 'vis')] for i in range(33)]
            frames.append({'t': r.timestamp_ms, 'w': r.width, 'h': r.height,
                           'lm': None if not r.detected else [[round(float(c), 6) for c in p] for p in arr]})
            m = measure_frame(np.array(arr, dtype=float), view, r.width, r.height, near)
            near = m['near_side'] or near
            counter.update(m['hip_height'] if m['valid'] and not m['view_mismatch'] else math.nan, float(r.timestamp_ms))
            kn = m['near_side'] and m.get(f"knee_angle_{m['near_side']}")
            expected.append({'valid': m['valid'], 'kneeL': clean(m['knee_angle_left']), 'kneeR': clean(m['knee_angle_right']),
                             'inwardL': clean(m['knee_inward_left']), 'hipHeight': clean(m['hip_height']),
                             'nearSide': m['near_side'], 'kneeNear': clean(kn) if view == 'side' else None})
        # Session features and model output from the Python pipeline (reps.csv from 04_build_features.py).
        vr = reps_all[reps_all.video_id == vid]
        share = float(np.average(vr.usable_frame_share, weights=vr.end_frame - vr.start_frame + 1))
        pred = model.predict_session(reps_by_video(vr)[vid], view, share)
        session = {'reps': int(len(vr)), 'trackingShare': share, 'features': {k: clean(pred.features.get(k)) for k in FEATURE_NAMES},
                   'status': pred.status, 'label': pred.label, 'pBad': clean(pred.p_bad),
                   'repTimes': vr[['start_ms', 'bottom_ms', 'end_ms']].to_dict('records')}
        out['cases'].append({'video_id': vid, 'view': view, 'frames': frames, 'expected': expected, 'expectedReps': counter.count,
                             'expectedSession': session})
        print(vid, len(frames), 'frames, python reps', counter.count)
    p = ROOT / 'ml' / 'tests' / 'fixtures' / 'parity_real_landmarks.json'
    p.write_text(json.dumps(out), encoding='utf-8')
    print('wrote', p, p.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
