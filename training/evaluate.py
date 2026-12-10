r"""Metrics and plots for the session-level squat form model.

Used by train.py. Can also be run alone to re-evaluate the saved production model on
the held-out test sessions (it only reads; it never retrains):

  ml\.venv\Scripts\python -m training.evaluate
"""
from __future__ import annotations

import json
import sys

import matplotlib

matplotlib.use('Agg')
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from sklearn.metrics import (accuracy_score, brier_score_loss, confusion_matrix, f1_score,  # noqa: E402
                             precision_recall_fscore_support, roc_auc_score)

from .config import CLASSES, EVAL_DIR, PLOTS_DIR, PROCESSED, UNCERTAIN_BAND  # noqa: E402

# Colours: one neutral series colour plus one highlight (selected model).
INK = '#1f2933'
MUTED = '#9aa5b1'
ACCENT = '#2563eb'


def metrics(y_true, y_pred, p_bad=None) -> dict:
    """y_* are 0/1 with 1 = bad. Returns plain numbers only (JSON-safe)."""
    y_true = np.asarray(y_true, dtype=int)
    y_pred = np.asarray(y_pred, dtype=int)
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1])
    tn, fp, fn, tp = (int(x) for x in cm.ravel())
    p, r, f, s = precision_recall_fscore_support(y_true, y_pred, labels=[0, 1], zero_division=0)
    out = {
        'n': int(len(y_true)),
        'accuracy': float(accuracy_score(y_true, y_pred)),
        'macro_f1': float(f1_score(y_true, y_pred, average='macro', labels=[0, 1], zero_division=0)),
        'per_class': {CLASSES[i]: {'precision': float(p[i]), 'recall': float(r[i]), 'f1': float(f[i]), 'support': int(s[i])} for i in (0, 1)},
        # False positive = a GOOD session flagged as bad (what a user would find most annoying).
        'false_positive_rate': float(fp / (fp + tn)) if (fp + tn) else None,
        'false_negative_rate': float(fn / (fn + tp)) if (fn + tp) else None,
        'confusion_matrix': {'labels': list(CLASSES), 'rows_true_cols_pred': cm.tolist()},
    }
    if p_bad is not None:
        p_bad = np.asarray(p_bad, dtype=float)
        out['brier'] = float(brier_score_loss(y_true, p_bad))
        out['roc_auc'] = float(roc_auc_score(y_true, p_bad)) if len(set(y_true)) == 2 else None
        lo, hi = UNCERTAIN_BAND
        decided = (p_bad <= lo) | (p_bad >= hi)
        out['uncertain_band'] = [lo, hi]
        out['decided_share'] = float(decided.mean())
        out['accuracy_when_decided'] = float(accuracy_score(y_true[decided], y_pred[decided])) if decided.any() else None
    return out


def by_view(df: pd.DataFrame, pred_col: str, prob_col: str | None) -> dict:
    out = {}
    for view, g in df.groupby('view'):
        out[view] = metrics(g.y, g[pred_col], g[prob_col] if prob_col else None)
    return out


def plot_confusion(cm, title: str, path) -> None:
    cm = np.asarray(cm)
    fig, ax = plt.subplots(figsize=(3.6, 3.2), dpi=150)
    ax.imshow(cm, cmap='Blues', vmin=0, vmax=max(1, cm.max()))
    for i in range(2):
        for j in range(2):
            ax.text(j, i, str(cm[i, j]), ha='center', va='center', fontsize=13,
                    color='white' if cm[i, j] > cm.max() / 2 else INK)
    ax.set_xticks([0, 1], [f'pred {c}' for c in CLASSES])
    ax.set_yticks([0, 1], [f'true {c}' for c in CLASSES])
    ax.set_title(title, fontsize=9, color=INK)
    for s in ax.spines.values():
        s.set_visible(False)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def plot_model_comparison(cv: dict, selected: str, path) -> None:
    names = list(cv)
    means = [cv[n]['macro_f1_mean'] for n in names]
    sds = [cv[n]['macro_f1_sd'] for n in names]
    fig, ax = plt.subplots(figsize=(6, 2.8), dpi=150)
    y = np.arange(len(names))
    colors = [ACCENT if n == selected else MUTED for n in names]
    ax.barh(y, means, xerr=sds, color=colors, height=0.55, error_kw={'ecolor': INK, 'lw': 1, 'capsize': 3})
    for i, m in enumerate(means):
        ax.text(min(m + sds[i] + 0.02, 0.98), i, f'{m:.2f}', va='center', fontsize=8, color=INK)
    ax.axvline(0.5, color=MUTED, lw=0.8, ls='--')
    ax.set_yticks(y, names, fontsize=8)
    ax.set_xlim(0, 1)
    ax.set_xlabel('macro-F1, participant-grouped CV on train+val (mean ± sd over repeats)', fontsize=8)
    ax.invert_yaxis()
    for s in ('top', 'right'):
        ax.spines[s].set_visible(False)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def plot_calibration(y, p, path, bins: int = 5) -> None:
    y, p = np.asarray(y), np.asarray(p)
    edges = np.linspace(0, 1, bins + 1)
    idx = np.clip(np.digitize(p, edges) - 1, 0, bins - 1)
    xs, ys, ns = [], [], []
    for b in range(bins):
        m = idx == b
        if m.any():
            xs.append(p[m].mean())
            ys.append(y[m].mean())
            ns.append(int(m.sum()))
    fig, ax = plt.subplots(figsize=(3.6, 3.4), dpi=150)
    ax.plot([0, 1], [0, 1], color=MUTED, lw=0.8, ls='--')
    ax.plot(xs, ys, marker='o', color=ACCENT, lw=1.5)
    for x, yy, n in zip(xs, ys, ns):
        ax.annotate(f'n={n}', (x, yy), textcoords='offset points', xytext=(4, -10), fontsize=7, color=INK)
    ax.set_xlabel('predicted P(bad)', fontsize=8)
    ax.set_ylabel('observed share bad', fontsize=8)
    ax.set_title('Calibration (out-of-fold, train+val)', fontsize=9, color=INK)
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    for s in ('top', 'right'):
        ax.spines[s].set_visible(False)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def plot_coefficients(names, coefs, path) -> None:
    order = np.argsort(np.abs(coefs))
    fig, ax = plt.subplots(figsize=(6, 4), dpi=150)
    c = np.asarray(coefs)[order]
    ax.barh(np.asarray(names)[order], c, color=[ACCENT if v > 0 else MUTED for v in c], height=0.6)
    ax.axvline(0, color=INK, lw=0.8)
    ax.set_xlabel('standardised coefficient (+ pushes towards "bad")', fontsize=8)
    ax.tick_params(axis='y', labelsize=7)
    for s in ('top', 'right'):
        ax.spines[s].set_visible(False)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def gated_test() -> dict:
    """What the APP would show for each test session (front/side, all of them, including
    excluded ones): status and verdict after the input checks in predict.py."""
    from .features import reps_by_video
    from .predict import load_model
    model = load_model()
    reps = pd.read_csv(PROCESSED / 'reps.csv')
    by = reps_by_video(reps)
    s = pd.read_csv(PROCESSED / 'session_features.csv')
    rows = []
    for r in s[s.split == 'test'].itertuples():
        vr = reps[reps.video_id == r.video_id]
        share = float(np.average(vr.usable_frame_share, weights=vr.end_frame - vr.start_frame + 1)) if len(vr) else 0.0
        p = model.predict_session(by.get(r.video_id, []), r.view, share)
        rows.append({'video_id': r.video_id, 'view': r.view, 'label': r.label, 'included_in_metrics': bool(r.included),
                     'status': p.status, 'verdict': p.label, 'correct': None if p.label is None else p.label == r.label})
    df = pd.DataFrame(rows)
    decided = df[df.verdict.notna()]
    return {'sessions': rows, 'n': int(len(df)), 'status_counts': df.status.value_counts().to_dict(),
            'verdicts': int(len(decided)), 'verdicts_correct': int(decided.correct.sum()) if len(decided) else 0}


def main() -> int:
    """Re-evaluate the saved production model on the test split (no retraining)."""
    from .predict import load_model
    from .config import FEATURE_NAMES
    model = load_model()
    s = pd.read_csv(PROCESSED / 'session_features.csv')
    t = s[s.included & (s.split == 'test')].copy()
    t['y'] = (t.label == 'bad').astype(int)
    p = model.predict_proba_matrix(t[FEATURE_NAMES].to_numpy(dtype=float))
    t['p_bad'] = p
    t['pred'] = (p >= 0.5).astype(int)
    m = metrics(t.y, t.pred, t.p_bad)
    print(json.dumps(m, indent=1))
    saved = json.loads((EVAL_DIR / 'evaluation.json').read_text(encoding='utf-8'))['test']['selected']
    same = abs(saved['macro_f1'] - m['macro_f1']) < 1e-9 and saved['confusion_matrix'] == m['confusion_matrix']
    print('matches saved evaluation:', same)
    g = gated_test()
    (EVAL_DIR / 'gated_test.json').write_text(json.dumps(g, indent=2), encoding='utf-8')
    print('app-gated test:', g['status_counts'], f"verdicts {g['verdicts']}, correct {g['verdicts_correct']}")
    return 0 if same else 1


if __name__ == '__main__':
    sys.exit(main())
