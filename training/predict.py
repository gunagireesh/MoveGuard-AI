r"""Reusable prediction module for the session-level squat form model.

Loads models/production/squat_form_model.json (no scikit-learn needed) and applies the
same gating as the app: unsupported view, too few reps, poor tracking, missing joint
measurements and out-of-range inputs give a clear non-verdict instead of a guess.

Example:
  from training.predict import load_model
  model = load_model()
  result = model.predict_session(rep_dicts, view='front', usable_share=0.95)

  ml\.venv\Scripts\python -m training.predict data/processed/reps.csv subject_013_squat_bad_front
"""
from __future__ import annotations

import json
import math
import sys
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from .config import PRODUCTION
from .features import feature_vector, session_features

MODEL_JSON = PRODUCTION / 'squat_form_model.json'


@dataclass
class Prediction:
    status: str                 # 'ok' | 'uncertain' | 'not-reliable-view' | 'insufficient-data' | 'unsupported-view'
    label: str | None           # 'good' | 'bad' when status == 'ok', else None
    p_bad: float | None         # model output; None when the model was not run
    reasons: list[str] = field(default_factory=list)
    contributions: list[dict] = field(default_factory=list)  # largest feature contributions (log-odds)
    features: dict[str, float] = field(default_factory=dict)


class SquatFormModel:
    def __init__(self, spec: dict):
        self.spec = spec
        self.names: list[str] = spec['feature_names']
        self.views: dict[str, str] = spec['feature_views']
        self.impute = np.asarray(spec['impute_mean'], dtype=float)
        self.mean = np.asarray(spec['scale_mean'], dtype=float)
        self.std = np.asarray(spec['scale_std'], dtype=float)
        self.coef = np.asarray(spec['coef'], dtype=float)
        self.intercept = float(spec['intercept'])
        self.d = spec['decision']

    # -- raw model -----------------------------------------------------------
    def standardise(self, X: np.ndarray) -> np.ndarray:
        X = np.where(np.isnan(X), self.impute, X)
        return (X - self.mean) / self.std

    def predict_proba_matrix(self, X: np.ndarray) -> np.ndarray:
        z = self.standardise(np.atleast_2d(np.asarray(X, dtype=float)))
        return 1 / (1 + np.exp(-(z @ self.coef + self.intercept)))

    # -- gated session prediction (what the app shows) ------------------------
    def predict_session(self, reps: list[dict], view: str, usable_share: float) -> Prediction:
        d = self.d
        if view not in d['supported_views']:
            return Prediction('unsupported-view', None, None, [f'The model supports {" and ".join(d["supported_views"])} view only.'])
        reasons = []
        if len(reps) < d['min_reps']:
            reasons.append(f'Only {len(reps)} counted rep(s); at least {d["min_reps"]} are needed.')
        if not (usable_share >= d['min_usable_share']):
            reasons.append(f'Full-body tracking during reps was {usable_share:.0%}; at least {d["min_usable_share"]:.0%} is needed.')
        if reasons:
            return Prediction('insufficient-data', None, None, reasons)
        f = session_features(reps, view)
        x = feature_vector(f)
        required = [i for i, n in enumerate(self.names) if self.views[n] in ('all', view) and n != 'side_heel_lift_median']
        missing = [self.names[i] for i in required if math.isnan(x[i])]
        if missing:
            return Prediction('insufficient-data', None, None, [f'Could not measure: {", ".join(missing)}.'], features=f)
        z = self.standardise(x[None, :])[0]
        p = float(1 / (1 + math.exp(-(z @ self.coef + self.intercept))))
        contrib = sorted(({'feature': n, 'value': None if math.isnan(x[i]) else float(x[i]), 'log_odds': float(z[i] * self.coef[i])}
                          for i, n in enumerate(self.names) if n != 'view_side' and self.views[n] in ('all', view) and not math.isnan(x[i])),
                         key=lambda c: -abs(c['log_odds']))[:3]
        far = [self.names[i] for i in required if abs(z[i]) > d['out_of_range_z']]
        lo, hi = d['uncertain_band']
        if view not in d['reliable_views']:
            return Prediction('not-reliable-view', None, p, ['In testing the model could not reliably separate good and bad sessions from this view.'], contrib, f)
        if far:
            return Prediction('uncertain', None, p, [f'Unusual measurement(s) outside the training range: {", ".join(far)}.'], contrib, f)
        if lo < p < hi:
            return Prediction('uncertain', None, p, ['The measurements are between typical good and bad sessions.'], contrib, f)
        return Prediction('ok', 'bad' if p >= d['threshold'] else 'good', p, [], contrib, f)


def load_model(path: Path = MODEL_JSON) -> SquatFormModel:
    return SquatFormModel(json.loads(Path(path).read_text(encoding='utf-8')))


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print(__doc__)
        return 1
    import pandas as pd
    from .features import reps_by_video
    reps = pd.read_csv(argv[0])
    vid = argv[1]
    vr = reps[reps.video_id == vid]
    if vr.empty:
        print(f'no reps for {vid}')
        return 1
    share = float(np.average(vr.usable_frame_share, weights=vr.end_frame - vr.start_frame + 1))
    pred = load_model().predict_session(reps_by_video(vr)[vid], vr.view.iat[0], share)
    print(json.dumps(pred.__dict__, indent=1, default=float))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
