r"""Step 4: per-frame and per-rep squat features from the extracted landmarks.

Uses squat_features.py, a port of the web app's Phase 3 maths, so the numbers mean
the same thing as in the live app. Labels stay at the video level: every rep
inherits its video's Good/Bad label in `video_label`, and `rep_label_verified`
is False until a person reviews it (see data/annotations/).

Outputs:
  data/processed/frame_features.parquet   one row per frame (smoothed signals, phase, validity)
  data/processed/reps.parquet / reps.csv  one row per counted rep, with traceability to video and frames
  data/processed/rep_events.csv           shallow and cancelled movements (not counted as reps)

  ml\\.venv\\Scripts\\python ml/scripts/04_build_features.py
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import METADATA, PROCESSED  # noqa: E402
from squat_features import BASELINE_TAU_MS, KEY_LANDMARKS, SIGNAL_TAU_MS, RepCounter, Smoother, measure_frame  # noqa: E402

WRONG_VIEW_MS = 1000
SIGNALS = ['knee_angle_left', 'knee_angle_right', 'hip_angle_left', 'hip_angle_right', 'trunk_lean',
           'knee_inward_left', 'knee_inward_right', 'hip_tilt', 'hip_below_knee', 'heel_y', 'toe_y']
BASELINE_SIGNALS = ['knee_inward_left', 'knee_inward_right', 'hip_tilt', 'heel_y', 'toe_y']


def nanmin(s: pd.Series) -> float:
    return float(s.min()) if s.notna().any() else math.nan


def nanmax(s: pd.Series) -> float:
    return float(s.max()) if s.notna().any() else math.nan


def process_video(lmdf: pd.DataFrame, meta: dict) -> tuple[pd.DataFrame, list[dict], list[dict]]:
    view = meta['view']
    arr = lmdf[[c for c in lmdf.columns if c.startswith('lm')]].to_numpy(dtype=float).reshape(len(lmdf), 33, 4)
    smoothers = {k: Smoother(SIGNAL_TAU_MS) for k in SIGNALS}
    baseline = {k: Smoother(BASELINE_TAU_MS) for k in BASELINE_SIGNALS}
    counter = RepCounter()
    near = None
    wrong_since = None
    rows = []
    starts_baseline: dict[float, dict] = {}
    prev_phase = 'not-ready'

    for i, r in enumerate(lmdf[['frame', 'timestamp_ms', 'width', 'height', 'detected']].itertuples(index=False)):
        t = float(r.timestamp_ms)
        lm = arr[i]
        m = measure_frame(lm, view, int(r.width), int(r.height), near)
        if m['near_side']:
            near = m['near_side']
        if m['view_mismatch']:
            wrong_since = t if wrong_since is None else wrong_since
        else:
            wrong_since = None
        wrong_view = wrong_since is not None and t - wrong_since >= WRONG_VIEW_MS
        usable = m['valid'] and not wrong_view
        sm = {k: smoothers[k].push(m[k] if usable else math.nan, t) for k in SIGNALS}
        phase = counter.update(m['hip_height'] if usable else math.nan, t)
        if usable and phase == 'standing':
            for k in BASELINE_SIGNALS:
                if not math.isnan(sm[k]):
                    baseline[k].push(sm[k], t)
        if prev_phase == 'standing' and phase == 'descending':
            starts_baseline[t] = {k: baseline[k].value for k in BASELINE_SIGNALS}
        prev_phase = phase
        vis = lm[KEY_LANDMARKS, 3]
        rows.append({
            'frame': int(r.frame), 'timestamp_ms': t, 'detected': bool(r.detected), 'valid': bool(m['valid']),
            'wrong_view': bool(wrong_view), 'usable': bool(usable), 'near_side': m['near_side'] if view != 'front' else None,
            'phase': phase, 'depth': counter.depth if usable else math.nan, 'hip_height_px': m['hip_height'],
            'leg_length_px': m['leg_length'], 'shoulder_ratio': m['shoulder_ratio'],
            'key_visibility_mean': float(np.nanmean(vis)) if not np.all(np.isnan(vis)) else math.nan,
            **{f'{k}': sm[k] for k in SIGNALS},
        })
    ff = pd.DataFrame(rows)

    reps, other = [], []
    for ev in counter.events:
        if ev['type'] != 'rep':
            other.append({'video_id': meta['video_id'], **ev})
            continue
        # Rep frames are [start, end): the end frame is already back to standing. Same as the app's
        # RepAccumulator, which stops collecting before the frame that completes the rep (Phase 5 parity fix).
        seg = ff[(ff.timestamp_ms >= ev['start_ms']) & (ff.timestamp_ms < ev['end_ms'])]
        segu = seg[seg.usable]
        base = starts_baseline.get(ev['start_ms'], {})
        def delta_max(col):
            b = base.get(col)
            return nanmax(segu[col] - b) if b is not None and segu[col].notna().any() else math.nan
        tilt_d = (segu['hip_tilt'] - base['hip_tilt']) if base.get('hip_tilt') is not None else pd.Series(dtype=float)
        heel_lift = toe_shift = math.nan
        heel_frames = int(segu['heel_y'].notna().sum())
        if base.get('heel_y') is not None and base.get('toe_y') is not None and heel_frames:
            lift = base['heel_y'] - segu['heel_y']
            j = lift.idxmax()
            heel_lift = float(lift[j])
            toe_shift = float(abs(segu.loc[j, 'toe_y'] - base['toe_y']))
        heel_ok = len(segu) > 0 and heel_frames / len(segu) >= 0.7
        kl, kr = nanmin(segu.knee_angle_left), nanmin(segu.knee_angle_right)
        il, ir = delta_max('knee_inward_left'), delta_max('knee_inward_right')
        side = segu.near_side.mode().iat[0] if view != 'front' and segu.near_side.notna().any() else None
        reps.append({
            'rep_id': f"{meta['video_id']}_rep{ev['count']:02d}",
            'participant_id': meta['participant_id'], 'video_id': meta['video_id'], 'view': meta['view'],
            'video_label': meta['label'], 'rep_label_verified': False, 'rep_index': ev['count'],
            'start_frame': int(seg.frame.iloc[0]), 'end_frame': int(seg.frame.iloc[-1]),
            'start_ms': ev['start_ms'], 'bottom_ms': ev['bottom_ms'], 'end_ms': ev['end_ms'],
            'rep_duration_ms': ev['end_ms'] - ev['start_ms'], 'descent_ms': ev['bottom_ms'] - ev['start_ms'], 'ascent_ms': ev['end_ms'] - ev['bottom_ms'],
            'peak_depth': ev['peak_depth'], 'near_side': side,
            'min_knee_angle_left': kl, 'min_knee_angle_right': kr,
            'min_hip_angle_left': nanmin(segu.hip_angle_left), 'min_hip_angle_right': nanmin(segu.hip_angle_right),
            'max_trunk_lean': nanmax(segu.trunk_lean), 'max_hip_below_knee': nanmax(segu.hip_below_knee),
            'max_knee_inward_left': il, 'max_knee_inward_right': ir,
            'knee_inward_lr_diff': abs(il - ir) if not (math.isnan(il) or math.isnan(ir)) else math.nan,
            'knee_angle_lr_diff': abs(kl - kr) if not (math.isnan(kl) or math.isnan(kr)) else math.nan,
            'max_hip_tilt_change': float(tilt_d.loc[tilt_d.abs().idxmax()]) if len(tilt_d.dropna()) else math.nan,
            'heel_lift': heel_lift if heel_ok else math.nan, 'toe_shift': toe_shift if heel_ok else math.nan,
            'usable_frame_share': len(segu) / len(seg) if len(seg) else 0.0,
            'key_visibility_mean': float(seg.key_visibility_mean.mean()),
        })
    for c in ('participant_id', 'video_id', 'view'):
        ff.insert(0, c, meta[c])
    ff.insert(3, 'video_label', meta['label'])
    return ff, reps, other


def main() -> int:
    videos = pd.read_csv(METADATA / 'videos.csv')
    lm_dir = PROCESSED / 'landmarks'
    frames, reps, other = [], [], []
    for v in videos.to_dict('records'):
        p = lm_dir / f"{v['video_id']}.parquet"
        if not p.exists():
            continue
        ff, r, o = process_video(pd.read_parquet(p), v)
        frames.append(ff)
        reps += r
        other += o
        print(f"{v['video_id']}: {len(r)} reps, {sum(1 for e in o if e['type'] == 'shallow')} shallow, {sum(1 for e in o if e['type'] == 'cancelled')} cancelled", flush=True)
    if not frames:
        print('No landmark files found. Run 03_extract_landmarks.py first.')
        return 1
    pd.concat(frames, ignore_index=True).to_parquet(PROCESSED / 'frame_features.parquet', index=False)
    rdf = pd.DataFrame(reps)
    rdf.to_parquet(PROCESSED / 'reps.parquet', index=False)
    rdf.to_csv(PROCESSED / 'reps.csv', index=False)
    pd.DataFrame(other).to_csv(PROCESSED / 'rep_events.csv', index=False)
    print(f'{len(frames)} videos, {len(rdf)} reps written.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
