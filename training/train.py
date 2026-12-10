r"""Train and compare session-level squat form models.

  ml\.venv\Scripts\python -m training.preprocess   (build data/processed/session_features.csv)
  ml\.venv\Scripts\python -m training.train
  ml\.venv\Scripts\python -m training.export_model

Protocol (fixed in config.py before results were seen):
  1. Only included front/side sessions (duplicates, <3 reps, <80% tracking excluded).
  2. Candidates: rule baseline (app thresholds, no fitting), logistic regression,
     random forest, histogram gradient boosting.
  3. Train -> validation: fit on the train split, score on the validation split.
  4. Participant-grouped CV on train+val (StratifiedGroupKFold, repeated with 10 seeds):
     every participant's sessions stay in one fold. Preprocessing is inside the
     pipeline, so it is fitted on the training folds only.
  5. Selection: best mean CV macro-F1; forest/boosting must beat logistic regression
     by COMPLEXITY_MARGIN to be preferred (exact browser port + explainability).
  6. The selected model is refitted on train+val and scored ONCE on the test split.
"""
from __future__ import annotations

import json
import sys
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from . import evaluate as ev
from .config import (CHECKPOINTS, COMPLEXITY_MARGIN, CV_FOLDS, EVAL_DIR, FEATURE_NAMES, FEATURES, IDENTIFIER_COLUMNS, MODEL_NAME,
                     MODEL_STATUS, MODEL_STATUS_NOTE, MODEL_VERSION, PLOTS_DIR, PROCESSED, PRODUCTION, RULE_SESSION_SHARE, SEED)
from .features import reps_by_video, rule_flag_share

CV_REPEATS = 10


def candidates() -> dict[str, Pipeline]:
    return {
        'logistic_regression': Pipeline([
            ('impute', SimpleImputer(strategy='mean', keep_empty_features=True)),
            ('scale', StandardScaler()),
            ('model', LogisticRegression(C=0.5, class_weight='balanced', max_iter=5000)),
        ]),
        'random_forest': Pipeline([
            ('impute', SimpleImputer(strategy='mean', keep_empty_features=True)),
            ('model', RandomForestClassifier(n_estimators=400, max_depth=3, min_samples_leaf=3, class_weight='balanced', random_state=SEED)),
        ]),
        'gradient_boosting': Pipeline([
            # HistGradientBoosting handles missing values natively.
            ('model', HistGradientBoostingClassifier(max_depth=2, learning_rate=0.05, max_iter=150, min_samples_leaf=5,
                                                     l2_regularization=1.0, class_weight='balanced', random_state=SEED)),
        ]),
    }


def load_sessions() -> pd.DataFrame:
    s = pd.read_csv(PROCESSED / 'session_features.csv')
    s = s[s.included].reset_index(drop=True)
    s['y'] = (s.label == 'bad').astype(int)
    # Leakage guards: no identifier is a feature; no participant in two splits; no duplicate file kept.
    assert not set(FEATURE_NAMES) & set(IDENTIFIER_COLUMNS)
    assert s.groupby('participant_id').split.nunique().max() == 1
    return s


def rule_scores(s: pd.DataFrame) -> np.ndarray:
    reps = pd.read_csv(PROCESSED / 'reps.csv')
    by_vid = reps_by_video(reps)
    return np.array([rule_flag_share(by_vid[v]) for v in s.video_id])


def grouped_cv(s: pd.DataFrame, rule: np.ndarray) -> tuple[dict, dict]:
    X = s[FEATURE_NAMES].to_numpy(dtype=float)
    y = s.y.to_numpy()
    g = s.participant_id.to_numpy()
    results: dict[str, list[float]] = {'rule_baseline': []}
    oof: dict[str, np.ndarray] = {}
    for name in candidates():
        results[name] = []
    oof_sum = {n: np.zeros(len(s)) for n in results}
    for rep in range(CV_REPEATS):
        cv = StratifiedGroupKFold(n_splits=CV_FOLDS, shuffle=True, random_state=SEED + rep)
        preds = {n: np.zeros(len(s)) for n in results}
        for tr, te in cv.split(X, y, g):
            assert not set(g[tr]) & set(g[te])
            preds['rule_baseline'][te] = rule[te]
            for name, pipe in candidates().items():
                pipe.fit(X[tr], y[tr])
                preds[name][te] = pipe.predict_proba(X[te])[:, 1]
        for n in results:
            thr = RULE_SESSION_SHARE if n == 'rule_baseline' else 0.5
            results[n].append(ev.metrics(y, (preds[n] >= thr).astype(int))['macro_f1'])
            oof_sum[n] += preds[n]
    summary = {n: {'macro_f1_mean': float(np.mean(v)), 'macro_f1_sd': float(np.std(v)), 'repeats': CV_REPEATS, 'folds': CV_FOLDS}
               for n, v in results.items()}
    for n in results:
        oof[n] = oof_sum[n] / CV_REPEATS
    return summary, oof


def diagnostics(dev: pd.DataFrame) -> dict:
    """Post-hoc investigation of weak spots. Grouped CV on train+val ONLY; never used for
    selection and never scored on the test split (which had already been used once)."""
    def cv_f1(df: pd.DataFrame, cols: list[str]) -> dict:
        X, y, g = df[cols].to_numpy(dtype=float), df.y.to_numpy(), df.participant_id.to_numpy()
        f1s = []
        for rep in range(CV_REPEATS):
            cv = StratifiedGroupKFold(n_splits=min(CV_FOLDS, df.participant_id.nunique()), shuffle=True, random_state=SEED + rep)
            p = np.zeros(len(df))
            for tr, te in cv.split(X, y, g):
                pipe = candidates()['logistic_regression']
                pipe.fit(X[tr], y[tr])
                p[te] = pipe.predict_proba(X[te])[:, 1]
            f1s.append(ev.metrics(y, (p >= 0.5).astype(int))['macro_f1'])
        return {'n': int(len(df)), 'macro_f1_mean': float(np.mean(f1s)), 'macro_f1_sd': float(np.std(f1s))}
    common = [f['name'] for f in FEATURES if f['views'] == 'all' and f['name'] != 'view_side']
    timing = ['rep_duration_s_median', 'descent_s_median', 'ascent_s_median']
    out = {'note': 'diagnostic only: not used for model selection, not evaluated on test'}
    for view in ('front', 'side'):
        d = dev[dev.view == view]
        own = [f['name'] for f in FEATURES if f['views'] == view]
        out[f'lr_{view}_only_all_features'] = cv_f1(d, common + own)
        out[f'lr_{view}_only_joint_features'] = cv_f1(d, own)
        out[f'lr_{view}_only_timing_depth'] = cv_f1(d, timing + ['peak_depth_median'])
    return out


def select(cv: dict) -> tuple[str, str]:
    lr = cv['logistic_regression']['macro_f1_mean']
    best = max(cv, key=lambda n: cv[n]['macro_f1_mean'])
    if best in ('random_forest', 'gradient_boosting') and cv[best]['macro_f1_mean'] - lr < COMPLEXITY_MARGIN:
        return 'logistic_regression', (f'{best} scored {cv[best]["macro_f1_mean"]:.3f} vs logistic regression {lr:.3f}; '
                                       f'the gap is under the pre-set margin of {COMPLEXITY_MARGIN}, so the simpler, exactly portable and explainable model is kept')
    if best == 'rule_baseline':
        return best, 'the rule baseline scored best; no learned model is better than the existing app rules'
    return best, f'{best} has the best grouped-CV macro-F1 ({cv[best]["macro_f1_mean"]:.3f})'


def main() -> int:
    for d in (CHECKPOINTS, PRODUCTION, EVAL_DIR, PLOTS_DIR):
        d.mkdir(parents=True, exist_ok=True)
    s = load_sessions()
    rule = rule_scores(s)
    s['rule_share'] = rule
    tr_mask, va_mask, te_mask = (s.split == 'train').to_numpy(), (s.split == 'val').to_numpy(), (s.split == 'test').to_numpy()
    dev_mask = tr_mask | va_mask
    X = s[FEATURE_NAMES].to_numpy(dtype=float)
    y = s.y.to_numpy()

    counts = {sp: {'sessions': int(m.sum()), 'participants': int(s[m].participant_id.nunique()),
                   'good': int((y[m] == 0).sum()), 'bad': int((y[m] == 1).sum()),
                   'front': int((s[m].view == 'front').sum()), 'side': int((s[m].view == 'side').sum())}
              for sp, m in (('train', tr_mask), ('val', va_mask), ('test', te_mask))}
    print('counts', json.dumps(counts))

    # 3. train -> validation
    val = {'rule_baseline': ev.metrics(y[va_mask], (rule[va_mask] >= RULE_SESSION_SHARE).astype(int), rule[va_mask])}
    for name, pipe in candidates().items():
        pipe.fit(X[tr_mask], y[tr_mask])
        p = pipe.predict_proba(X[va_mask])[:, 1]
        val[name] = ev.metrics(y[va_mask], (p >= 0.5).astype(int), p)
    print('validation macro-F1', {n: round(m['macro_f1'], 3) for n, m in val.items()})

    # 4. grouped CV on train+val
    dev = s[dev_mask].reset_index(drop=True)
    cv, oof = grouped_cv(dev, rule[dev_mask])
    print('grouped CV macro-F1', {n: f"{m['macro_f1_mean']:.3f}±{m['macro_f1_sd']:.3f}" for n, m in cv.items()})
    oof_metrics = {}
    for n, p in oof.items():
        thr = RULE_SESSION_SHARE if n == 'rule_baseline' else 0.5
        oof_metrics[n] = ev.metrics(dev.y, (p >= thr).astype(int), p)
        dev[f'oof_{n}'] = p
        oof_metrics[n]['by_view'] = ev.by_view(dev.assign(pred=(p >= thr).astype(int), prob=p), 'pred', 'prob')

    diag = diagnostics(dev)
    print('diagnostics', {k: round(v['macro_f1_mean'], 3) for k, v in diag.items() if isinstance(v, dict)})

    # 5. selection
    selected, reason = select(cv)
    print('selected', selected, '-', reason)

    # checkpoints: every learned candidate refitted on train+val
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    fitted = {}
    for name, pipe in candidates().items():
        pipe.fit(X[dev_mask], y[dev_mask])
        fitted[name] = pipe
        joblib.dump(pipe, CHECKPOINTS / f'{name}_{stamp}.joblib')

    # 6. single test evaluation of the selected model (and the fixed rule baseline for reference)
    test = s[te_mask].copy()
    if selected == 'rule_baseline':
        p_test = rule[te_mask]
        pred_test = (p_test >= RULE_SESSION_SHARE).astype(int)
    else:
        p_test = fitted[selected].predict_proba(X[te_mask])[:, 1]
        pred_test = (p_test >= 0.5).astype(int)
    test['p_bad'], test['pred'] = p_test, pred_test
    rule_pred = (rule[te_mask] >= RULE_SESSION_SHARE).astype(int)
    test_metrics = {
        'selected': ev.metrics(test.y, pred_test, p_test),
        'selected_by_view': ev.by_view(test, 'pred', 'p_bad'),
        'rule_baseline': ev.metrics(test.y, rule_pred, rule[te_mask]),
    }
    test_metrics['selected']['sessions'] = test[['video_id', 'participant_id', 'view', 'label', 'p_bad', 'pred', 'rule_share']].assign(
        pred=lambda d: d.pred.map({0: 'good', 1: 'bad'})).round(4).to_dict('records')
    print('TEST', selected, json.dumps({k: test_metrics['selected'][k] for k in ('n', 'accuracy', 'macro_f1', 'false_positive_rate')}))

    # production model
    if selected != 'rule_baseline':
        joblib.dump(fitted[selected], PRODUCTION / 'squat_form_model.joblib')
    card = {
        'name': MODEL_NAME, 'version': MODEL_VERSION, 'trained_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'selected': selected, 'selection_reason': reason, 'target': 'session-level squat form (good/bad), front or side view',
        'positive_class': 'bad', 'feature_names': FEATURE_NAMES, 'sklearn_version': sklearn.__version__,
        'training_data': {'dataset': 'Mendeley kgbb3yn47p v3 (CC BY 4.0)', 'fit_on': 'train+val', 'counts': counts},
        'checkpoint_stamp': stamp, 'status': MODEL_STATUS, 'status_note': MODEL_STATUS_NOTE,
    }
    (PRODUCTION / 'model_card.json').write_text(json.dumps(card, indent=2), encoding='utf-8')

    # reports and plots
    evaluation = {'counts': counts, 'validation': val, 'grouped_cv': cv, 'out_of_fold': oof_metrics, 'diagnostics': diag,
                  'selected': selected, 'selection_reason': reason, 'test': test_metrics, 'card': card}
    (EVAL_DIR / 'evaluation.json').write_text(json.dumps(evaluation, indent=2, default=float), encoding='utf-8')
    dev.drop(columns=[c for c in dev.columns if c in FEATURE_NAMES]).to_csv(EVAL_DIR / 'out_of_fold_predictions.csv', index=False)
    test.drop(columns=[c for c in test.columns if c in FEATURE_NAMES]).to_csv(EVAL_DIR / 'test_predictions.csv', index=False)
    ev.plot_model_comparison(cv, selected, PLOTS_DIR / 'model_comparison_cv.png')
    ev.plot_confusion(test_metrics['selected']['confusion_matrix']['rows_true_cols_pred'], f'{selected}: held-out test (n={len(test)})', PLOTS_DIR / 'confusion_test_selected.png')
    ev.plot_confusion(oof_metrics[selected]['confusion_matrix']['rows_true_cols_pred'], f'{selected}: out-of-fold, train+val (n={len(dev)})', PLOTS_DIR / 'confusion_oof_selected.png')
    ev.plot_confusion(test_metrics['rule_baseline']['confusion_matrix']['rows_true_cols_pred'], f'rule baseline: held-out test (n={len(test)})', PLOTS_DIR / 'confusion_test_rule_baseline.png')
    if selected != 'rule_baseline':
        ev.plot_calibration(dev.y, oof[selected], PLOTS_DIR / 'calibration_oof_selected.png')
    if selected == 'logistic_regression':
        ev.plot_coefficients(FEATURE_NAMES, fitted[selected].named_steps['model'].coef_[0], PLOTS_DIR / 'lr_coefficients.png')
    print('wrote', EVAL_DIR / 'evaluation.json')
    return 0


if __name__ == '__main__':
    sys.exit(main())
