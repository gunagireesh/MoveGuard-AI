r"""Session features: turn a session's per-rep measurements into one model input vector.

The per-rep measurements are the same as the live app's RepRecord (Phase 3 maths,
ported in ml/scripts/squat_features.py). The TypeScript twin of this file is
frontend/src/features/squat/modelFeatures.ts; the parity test checks they agree.

Also holds the rule baseline, which re-applies the app's own observation thresholds.
"""
from __future__ import annotations

import math

import numpy as np
import pandas as pd

from .config import FEATURE_NAMES, FEATURES

# Same values as frontend/src/features/squat/observations.ts (OBSERVATION_THRESHOLDS).
OBS = dict(knee_inward=0.15, knee_inward_difference=0.12, knee_angle_difference=12.0, hip_tilt=0.05,
           trunk_lean=45.0, near_parallel_knee=100.0, heel_lift=0.03, toe_still=0.015)

REP_COLUMNS = ['view', 'near_side', 'peak_depth', 'rep_duration_ms', 'descent_ms', 'ascent_ms', 'key_visibility_mean',
               'min_knee_angle_left', 'min_knee_angle_right', 'min_hip_angle_left', 'min_hip_angle_right',
               'max_trunk_lean', 'max_hip_below_knee', 'max_knee_inward_left', 'max_knee_inward_right',
               'max_hip_tilt_change', 'heel_lift', 'toe_shift']


def _num(x) -> float:
    try:
        v = float(x)
    except (TypeError, ValueError):
        return math.nan
    return v


def _median(values) -> float:
    a = np.array([_num(v) for v in values], dtype=float)
    a = a[~np.isnan(a)]
    return float(np.median(a)) if a.size else math.nan


def _mean(values) -> float:
    a = np.array([_num(v) for v in values], dtype=float)
    a = a[~np.isnan(a)]
    return float(a.mean()) if a.size else math.nan


def _pair(a, b, fn) -> float:
    a, b = _num(a), _num(b)
    if math.isnan(a) or math.isnan(b):
        return math.nan
    return fn(a, b)


def _near(rep: dict, left_col: str, right_col: str) -> float:
    """Side view: the near-side value (the far side is missing by design)."""
    side = rep.get('near_side')
    if side == 'left':
        return _num(rep.get(left_col))
    if side == 'right':
        return _num(rep.get(right_col))
    vals = [v for v in (_num(rep.get(left_col)), _num(rep.get(right_col))) if not math.isnan(v)]
    return vals[0] if len(vals) == 1 else math.nan


def session_features(reps: list[dict], view: str) -> dict[str, float]:
    """Feature dict (in FEATURE_NAMES order) for one session of counted reps from one view."""
    if view not in ('front', 'side'):
        raise ValueError(f'unsupported view: {view}')
    f: dict[str, float] = {n: math.nan for n in FEATURE_NAMES}
    f['view_side'] = 1.0 if view == 'side' else 0.0
    f['peak_depth_median'] = _median(r.get('peak_depth') for r in reps)
    f['rep_duration_s_median'] = _median(_num(r.get('rep_duration_ms')) / 1000 for r in reps)
    f['descent_s_median'] = _median(_num(r.get('descent_ms')) / 1000 for r in reps)
    f['ascent_s_median'] = _median(_num(r.get('ascent_ms')) / 1000 for r in reps)
    f['visibility_mean'] = _mean(r.get('key_visibility_mean') for r in reps)
    if view == 'front':
        f['front_knee_angle_median'] = _median(_pair(r.get('min_knee_angle_left'), r.get('min_knee_angle_right'), lambda a, b: (a + b) / 2) for r in reps)
        f['front_knee_angle_lr_diff_median'] = _median(_pair(r.get('min_knee_angle_left'), r.get('min_knee_angle_right'), lambda a, b: abs(a - b)) for r in reps)
        f['front_knee_inward_max_median'] = _median(_pair(r.get('max_knee_inward_left'), r.get('max_knee_inward_right'), max) for r in reps)
        f['front_knee_inward_lr_diff_median'] = _median(_pair(r.get('max_knee_inward_left'), r.get('max_knee_inward_right'), lambda a, b: abs(a - b)) for r in reps)
        f['front_hip_tilt_abs_median'] = _median(abs(_num(r.get('max_hip_tilt_change'))) for r in reps)
    else:
        f['side_knee_angle_median'] = _median(_near(r, 'min_knee_angle_left', 'min_knee_angle_right') for r in reps)
        f['side_hip_angle_median'] = _median(_near(r, 'min_hip_angle_left', 'min_hip_angle_right') for r in reps)
        f['side_trunk_lean_median'] = _median(r.get('max_trunk_lean') for r in reps)
        f['side_hip_below_knee_median'] = _median(r.get('max_hip_below_knee') for r in reps)
        f['side_heel_lift_median'] = _median(r.get('heel_lift') for r in reps)
    assert list(f) == FEATURE_NAMES
    return f


def feature_vector(f: dict[str, float]) -> np.ndarray:
    return np.array([f[n] for n in FEATURE_NAMES], dtype=float)


def feature_descriptions() -> dict[str, str]:
    return {f['name']: f['desc'] for f in FEATURES}


# ---------------------------------------------------------------------------
# Rule baseline (the app's Phase 3 observations, no fitting)
# ---------------------------------------------------------------------------

def rep_observations(rep: dict) -> list[str]:
    """Observation ids the app would show for this rep (mirrors observations.ts)."""
    out: list[str] = []
    if rep.get('view') == 'front':
        il, ir = _num(rep.get('max_knee_inward_left')), _num(rep.get('max_knee_inward_right'))
        for side, v in (('left', il), ('right', ir)):
            if not math.isnan(v) and v >= OBS['knee_inward']:
                out.append(f'knee-inward-{side}')
        if not (math.isnan(il) or math.isnan(ir)) and abs(il - ir) >= OBS['knee_inward_difference']:
            out.append('knee-inward-uneven')
        al, ar = _num(rep.get('min_knee_angle_left')), _num(rep.get('min_knee_angle_right'))
        if not (math.isnan(al) or math.isnan(ar)) and abs(al - ar) >= OBS['knee_angle_difference']:
            out.append('knee-angle-uneven')
        t = _num(rep.get('max_hip_tilt_change'))
        if not math.isnan(t) and abs(t) >= OBS['hip_tilt']:
            out.append('hip-uneven')
    elif rep.get('view') == 'side':
        knee = _near(rep, 'min_knee_angle_left', 'min_knee_angle_right')
        hbk = _num(rep.get('max_hip_below_knee'))
        if not (not math.isnan(hbk) and hbk >= 0) and not math.isnan(knee) and knee > OBS['near_parallel_knee']:
            out.append('depth-above-parallel')
        tl = _num(rep.get('max_trunk_lean'))
        if not math.isnan(tl) and tl > OBS['trunk_lean']:
            out.append('trunk-lean')
        hl, ts = _num(rep.get('heel_lift')), _num(rep.get('toe_shift'))
        if not math.isnan(hl) and hl >= OBS['heel_lift'] and (0 if math.isnan(ts) else ts) < OBS['toe_still']:
            out.append('heel-lift')
    return out


def rule_flag_share(reps: list[dict]) -> float:
    """Share of reps with at least one observation."""
    if not reps:
        return math.nan
    return sum(1 for r in reps if rep_observations(r)) / len(reps)


def reps_by_video(reps: pd.DataFrame) -> dict[str, list[dict]]:
    cols = [c for c in REP_COLUMNS if c in reps.columns]
    out: dict[str, list[dict]] = {}
    for vid, g in reps.sort_values(['video_id', 'rep_index']).groupby('video_id', sort=False):
        out[vid] = g[cols].to_dict('records')
    return out
