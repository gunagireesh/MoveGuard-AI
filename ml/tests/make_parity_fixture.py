r"""Writes a parity fixture from REAL extracted landmarks, so the TypeScript app code and the
Python port can be checked against each other (frontend/parity/parity.test.ts).

  ml\.venv\Scripts\python ml\tests\make_parity_fixture.py
"""
import json
import math
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'ml' / 'scripts'))
from squat_features import RepCounter, measure_frame  # noqa: E402

CASES = [('subject_001_squat_bad_front', 'front'), ('subject_003_squat_bad_front', 'front')]


def clean(v):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else round(float(v), 6)


def main():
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
            import numpy as np
            m = measure_frame(np.array(arr, dtype=float), view, r.width, r.height, near)
            near = m['near_side'] or near
            counter.update(m['hip_height'] if m['valid'] and not m['view_mismatch'] else math.nan, float(r.timestamp_ms))
            expected.append({'valid': m['valid'], 'kneeL': clean(m['knee_angle_left']), 'kneeR': clean(m['knee_angle_right']),
                             'inwardL': clean(m['knee_inward_left']), 'hipHeight': clean(m['hip_height'])})
        out['cases'].append({'video_id': vid, 'view': view, 'frames': frames, 'expected': expected, 'expectedReps': counter.count})
        print(vid, len(frames), 'frames, python reps', counter.count)
    p = ROOT / 'ml' / 'tests' / 'fixtures' / 'parity_real_landmarks.json'
    p.write_text(json.dumps(out), encoding='utf-8')
    print('wrote', p, p.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
