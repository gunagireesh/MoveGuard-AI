r"""Export the production model for the browser app and for other runtimes.

  ml\.venv\Scripts\python -m training.export_model

Writes:
  models/production/squat_form_model.json   all numbers needed to run the model (imputer means,
                                            scaler, coefficients, thresholds, feature order, metrics)
  models/production/squat_form_model.onnx   ONNX graph of the same pipeline (checked with onnxruntime)
  frontend/src/features/squat/model/squatFormModel.json   copy of the JSON used by the app

The JSON is the deployment format for the app: logistic regression is a dot product,
so the TypeScript port is exact and needs no extra runtime (ONNX Runtime Web would add
several MB to the page for one dot product).
"""
from __future__ import annotations

import json
import shutil
import sys

import joblib
import numpy as np
import pandas as pd

from .config import (CLASSES, EVAL_DIR, FEATURE_NAMES, FEATURES, FRONTEND_MODEL, MIN_REPS, MIN_USABLE_SHARE, MODEL_STATUS, MODEL_STATUS_NOTE,
                     OUT_OF_RANGE_Z, PROCESSED, PRODUCTION, RELIABLE_VIEWS, SUPPORTED_VIEWS, UNCERTAIN_BAND)

ONNX_TOLERANCE = 1e-4


def build_spec() -> dict:
    card = json.loads((PRODUCTION / 'model_card.json').read_text(encoding='utf-8'))
    if card['selected'] != 'logistic_regression':
        raise SystemExit(f"export_model.py exports logistic regression only; selected model is {card['selected']}")
    pipe = joblib.load(PRODUCTION / 'squat_form_model.joblib')
    imp, sc, lr = pipe.named_steps['impute'], pipe.named_steps['scale'], pipe.named_steps['model']
    evaluation = json.loads((EVAL_DIR / 'evaluation.json').read_text(encoding='utf-8'))
    t = evaluation['test']['selected']
    oof = evaluation['out_of_fold']['logistic_regression']
    return {
        'schema': 'moveguard.squat-form-model/1',
        'name': card['name'], 'version': card['version'], 'trained_utc': card['trained_utc'],
        'status': MODEL_STATUS, 'status_note': MODEL_STATUS_NOTE,
        'type': 'logistic_regression', 'target': card['target'], 'classes': list(CLASSES), 'positive_class': 'bad',
        'feature_names': FEATURE_NAMES,
        'feature_views': {f['name']: f['views'] for f in FEATURES},
        'feature_descriptions': {f['name']: f['desc'] for f in FEATURES},
        'impute_mean': [float(x) for x in imp.statistics_],
        'scale_mean': [float(x) for x in sc.mean_],
        'scale_std': [float(x) for x in sc.scale_],
        'coef': [float(x) for x in lr.coef_[0]],
        'intercept': float(lr.intercept_[0]),
        'decision': {'threshold': 0.5, 'uncertain_band': list(UNCERTAIN_BAND), 'out_of_range_z': OUT_OF_RANGE_Z,
                     'min_reps': MIN_REPS, 'min_usable_share': MIN_USABLE_SHARE,
                     'supported_views': list(SUPPORTED_VIEWS), 'reliable_views': list(RELIABLE_VIEWS)},
        'evaluation': {
            'training_counts': card['training_data']['counts'],
            'grouped_cv_macro_f1': evaluation['grouped_cv']['logistic_regression'],
            'out_of_fold_by_view_macro_f1': {v: m['macro_f1'] for v, m in oof['by_view'].items()},
            'test': {k: t[k] for k in ('n', 'accuracy', 'macro_f1', 'false_positive_rate', 'false_negative_rate')},
        },
        'sklearn_version': card['sklearn_version'],
    }


def spec_predict(spec: dict, X: np.ndarray) -> np.ndarray:
    X = np.where(np.isnan(X), np.asarray(spec['impute_mean']), X)
    z = (X - np.asarray(spec['scale_mean'])) / np.asarray(spec['scale_std'])
    return 1 / (1 + np.exp(-(z @ np.asarray(spec['coef']) + spec['intercept'])))


def export_onnx(pipe, X: np.ndarray) -> dict:
    try:
        from skl2onnx import to_onnx
        from skl2onnx.common.data_types import FloatTensorType
        import onnxruntime as ort
    except Exception as e:  # pragma: no cover - reported, not fatal
        return {'ok': False, 'error': f'{type(e).__name__}: {e}'}
    onx = to_onnx(pipe, initial_types=[('features', FloatTensorType([None, len(FEATURE_NAMES)]))],
                  options={id(pipe.named_steps['model']): {'zipmap': False}}, target_opset=17)
    path = PRODUCTION / 'squat_form_model.onnx'
    path.write_bytes(onx.SerializeToString())
    sess = ort.InferenceSession(str(path), providers=['CPUExecutionProvider'])
    out = sess.run(None, {'features': X.astype(np.float32)})
    p_onnx = np.asarray(out[1])[:, 1]
    p_skl = pipe.predict_proba(X)[:, 1]
    diff = float(np.max(np.abs(p_onnx - p_skl)))
    return {'ok': diff < ONNX_TOLERANCE, 'path': str(path.relative_to(PRODUCTION.parents[1])), 'max_abs_diff_vs_sklearn': diff,
            'checked_rows': int(len(X))}


def main() -> int:
    spec = build_spec()
    pipe = joblib.load(PRODUCTION / 'squat_form_model.joblib')
    s = pd.read_csv(PROCESSED / 'session_features.csv')
    X = s[s.included][FEATURE_NAMES].to_numpy(dtype=float)
    diff = float(np.max(np.abs(spec_predict(spec, X) - pipe.predict_proba(X)[:, 1])))
    if diff > 1e-9:
        raise SystemExit(f'JSON spec does not reproduce sklearn (max diff {diff})')
    spec['export_checks'] = {'json_vs_sklearn_max_abs_diff': diff, 'checked_rows': int(len(X))}
    onnx = export_onnx(pipe, X)
    spec['export_checks']['onnx'] = onnx
    out = PRODUCTION / 'squat_form_model.json'
    out.write_text(json.dumps(spec, indent=2), encoding='utf-8')
    FRONTEND_MODEL.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(out, FRONTEND_MODEL)
    print(json.dumps(spec['export_checks'], indent=1))
    print('wrote', out, 'and', FRONTEND_MODEL)
    return 0 if onnx.get('ok') else 2


if __name__ == '__main__':
    sys.exit(main())
