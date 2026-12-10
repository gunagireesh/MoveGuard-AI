r"""Dataset readiness checks and the session-level training table.

  ml\.venv\Scripts\python -m training.preprocess      (from the project root)

Reads only Phase 4 outputs (never modifies them) and writes:
  reports/ml_evaluation/dataset_readiness.json
  reports/ml_evaluation/DATASET_READINESS_REPORT.md
  data/processed/session_features.csv      one row per front/side video (features + label + split + exclusion reason)
"""
from __future__ import annotations

import itertools
import json
import math
import sys
from datetime import datetime, timezone

import numpy as np
import pandas as pd

from .config import (ANNOTATIONS, EVAL_DIR, FEATURE_NAMES, FEATURES, METADATA, MIN_REPS, MIN_USABLE_SHARE, PROCESSED, SPLITS,
                     SUPPORTED_VIEWS)
from .features import reps_by_video, session_features

NEAR_DUP_CORR = 0.97


def load_inputs() -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    videos = pd.read_csv(METADATA / 'videos.csv')
    reps = pd.read_csv(PROCESSED / 'reps.csv')
    parts = pd.read_csv(SPLITS / 'participants.csv')
    videos = videos.merge(parts, on='participant_id', how='left')
    reps = reps.merge(parts, on='participant_id', how='left')
    return videos, reps, parts


def exact_duplicates(videos: pd.DataFrame) -> list[dict]:
    """Groups of byte-identical video files (same SHA-256)."""
    out = []
    for sha, g in videos.groupby('sha256'):
        if len(g) < 2:
            continue
        out.append({
            'sha256': sha,
            'videos': g.video_id.tolist(),
            'labels': sorted(g.label.unique().tolist()),
            'splits': sorted(g.split.unique().tolist()),
            'participants': sorted(g.participant_id.unique().tolist()),
            'conflicting_labels': g.label.nunique() > 1,
            'crosses_splits': g.split.nunique() > 1,
        })
    return out


def near_duplicates(videos: pd.DataFrame, exclude: set[str]) -> list[dict]:
    """Same-view video pairs whose hip-depth traces are almost identical (possible re-encodes)."""
    ff = pd.read_parquet(PROCESSED / 'frame_features.parquet', columns=['video_id', 'view', 'timestamp_ms', 'hip_height_px'])
    traces = {}
    for vid, g in ff.groupby('video_id'):
        if vid in exclude:
            continue
        s = g.sort_values('timestamp_ms').hip_height_px.to_numpy(dtype=float)
        if np.isnan(s).all():
            continue
        s = pd.Series(s).interpolate(limit_direction='both').to_numpy()
        traces[vid] = (g.view.iat[0], s)
    out = []
    for a, b in itertools.combinations(sorted(traces), 2):
        (va, sa), (vb, sb) = traces[a], traces[b]
        if va != vb or va not in SUPPORTED_VIEWS:
            continue
        n = min(len(sa), len(sb))
        if n < 30 or abs(len(sa) - len(sb)) / max(len(sa), len(sb)) > 0.05:
            continue
        x, y = sa[:n], sb[:n]
        if x.std() == 0 or y.std() == 0:
            continue
        c = float(np.corrcoef(x, y)[0, 1])
        if c > NEAR_DUP_CORR:
            out.append({'a': a, 'b': b, 'corr': round(c, 4)})
    return out


def build_sessions(videos: pd.DataFrame, reps: pd.DataFrame, dup_ids: set[str]) -> pd.DataFrame:
    by_vid = reps_by_video(reps)
    rows = []
    for v in videos.sort_values('video_id').to_dict('records'):
        if v['view'] not in SUPPORTED_VIEWS:
            continue
        vr = reps[reps.video_id == v['video_id']]
        n = len(vr)
        usable = float(np.average(vr.usable_frame_share, weights=vr.end_frame - vr.start_frame + 1)) if n else math.nan
        reason = ''
        if v['video_id'] in dup_ids:
            reason = 'duplicate file (byte-identical to another video)'
        elif n < MIN_REPS:
            reason = f'fewer than {MIN_REPS} counted reps ({n})'
        elif usable < MIN_USABLE_SHARE:
            reason = f'tracking below {MIN_USABLE_SHARE:.0%} of rep frames ({usable:.0%})'
        feats = session_features(by_vid.get(v['video_id'], []), v['view']) if n else {k: math.nan for k in FEATURE_NAMES}
        rows.append({'video_id': v['video_id'], 'participant_id': v['participant_id'], 'split': v['split'], 'view': v['view'],
                     'label': v['label'], 'n_reps': n, 'usable_share': usable, 'included': reason == '', 'exclusion_reason': reason,
                     **feats})
    return pd.DataFrame(rows)


def readiness() -> dict:
    videos, reps, parts = load_inputs()
    dups = exact_duplicates(videos)
    dup_ids = {vid for d in dups for vid in d['videos']}
    near = near_duplicates(videos, dup_ids)
    sessions = build_sessions(videos, reps, dup_ids)

    ann_path = ANNOTATIONS / 'rep_annotations_template.csv'
    ann = pd.read_csv(ann_path) if ann_path.exists() else pd.DataFrame()
    label_cols = [c for c in ('overall_rep_quality', 'reviewer') if c in ann.columns]
    filled = int(ann[label_cols].notna().any(axis=1).sum()) if label_cols and len(ann) else 0

    fs = reps[reps.view.isin(SUPPORTED_VIEWS)]
    missing = {}
    for view in SUPPORTED_VIEWS:
        r = fs[fs.view == view]
        missing[view] = {c: round(float(r[c].isna().mean()), 3) for c in r.columns if r[c].dtype != object and r[c].isna().any()}

    split_overlap = parts.groupby('participant_id').split.nunique().max() > 1
    inc = sessions[sessions.included]

    def counts(df: pd.DataFrame) -> dict:
        return {s: {'sessions': int(len(g)), 'participants': int(g.participant_id.nunique()),
                    'good': int((g.label == 'good').sum()), 'bad': int((g.label == 'bad').sum()),
                    'front': int((g.view == 'front').sum()), 'side': int((g.view == 'side').sum())}
                for s, g in df.groupby('split')}

    feat_missing = {}
    for f in FEATURES:
        sub = inc if f['views'] == 'all' else inc[inc.view == f['views']]
        if sub[f['name']].isna().any():
            feat_missing[f['name']] = f"{int(sub[f['name']].isna().sum())} of {len(sub)} {f['views']} sessions"
    report = {
        'generated_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'videos_total': int(len(videos)),
        'videos_by_view': videos.view.value_counts().to_dict(),
        'participants_total': int(videos.participant_id.nunique()),
        'participant_ids_present_in_all_tables': bool(reps.participant_id.notna().all() and videos.participant_id.notna().all()),
        'participants_without_split': sorted(videos[videos.split.isna()].participant_id.unique().tolist()),
        'reps_total': int(len(reps)),
        'reps_front_side_by_view_label': fs.groupby(['view', 'video_label']).size().rename('n').reset_index().to_dict('records'),
        'rep_labels_verified': int(reps.rep_label_verified.astype(str).str.lower().eq('true').sum()),
        'annotation_rows': int(len(ann)),
        'annotation_rows_filled': filled,
        'label_level': 'video (dataset filename/folder)',
        'participant_overlap_between_splits': bool(split_overlap),
        'exact_duplicate_groups': dups,
        'near_duplicate_pairs': near,
        'rep_missing_share_by_view': missing,
        'sessions_front_side': int(len(sessions)),
        'sessions_included': int(len(inc)),
        'sessions_excluded': sessions[~sessions.included][['video_id', 'split', 'label', 'exclusion_reason']].to_dict('records'),
        'included_counts_by_split': counts(inc),
        'included_feature_missing_counts': feat_missing,
    }
    return report, sessions


def write_markdown(r: dict) -> str:
    L = []
    L.append('# Phase 5 dataset readiness report\n')
    L.append(f"Generated {r['generated_utc']} by `training/preprocess.py` from the Phase 4 files (read-only).\n")
    L.append('## Verdict\n')
    L.append(f"- **Repetition-level labels: NOT available.** {r['rep_labels_verified']} of {r['reps_total']} reps are verified; "
             f"{r['annotation_rows_filled']} of {r['annotation_rows']} rows in `data/annotations/rep_annotations_template.csv` are filled. "
             'Every rep only inherits its video\'s Good/Bad label, and a "bad" video can contain good reps, so **no repetition-level classifier is trained.**')
    L.append(f"- **Session (video)-level labels: available** from the dataset itself ({r['label_level']}). "
             f"After exclusions, {r['sessions_included']} front/side sessions remain. This is small, so the model is evaluated with "
             'participant-grouped cross-validation plus one held-out test, and no claim of general accuracy is made.')
    L.append('- Participant IDs are preserved in every table; splits are participant-wise with '
             + ('**overlap found**' if r['participant_overlap_between_splits'] else 'no participant in more than one split') + '.\n')
    L.append('## Counts\n')
    L.append(f"- Videos: {r['videos_total']} ({', '.join(f'{k} {v}' for k, v in r['videos_by_view'].items())}); participants: {r['participants_total']}.")
    L.append(f"- Counted reps: {r['reps_total']} (all views). Front/side reps by view and video label:")
    for row in r['reps_front_side_by_view_label']:
        L.append(f"  - {row['view']} / {row['video_label']}: {row['n']}")
    L.append('\nIncluded sessions by split:\n')
    L.append('| split | sessions | participants | good | bad | front | side |')
    L.append('|---|---|---|---|---|---|---|')
    for s in ('train', 'val', 'test'):
        c = r['included_counts_by_split'].get(s)
        if c:
            L.append(f"| {s} | {c['sessions']} | {c['participants']} | {c['good']} | {c['bad']} | {c['front']} | {c['side']} |")
    L.append('\n## Duplicate videos (leakage and contradictory labels)\n')
    L.append('Byte-identical files (same SHA-256) found in the public dataset. All copies are excluded from training and evaluation:\n')
    for d in r['exact_duplicate_groups']:
        flags = [x for x, on in (('conflicting labels', d['conflicting_labels']), ('crosses splits', d['crosses_splits'])) if on]
        L.append(f"- {' = '.join(d['videos'])} ({', '.join(flags) or 'same label, same split'})")
    L.append(f"\nNear-duplicate check (same-view hip-height traces with correlation > {NEAR_DUP_CORR}): "
             + (', '.join(f"{p['a']} ~ {p['b']} ({p['corr']})" for p in r['near_duplicate_pairs']) or 'none found') + '.\n')
    L.append('## Excluded sessions\n')
    for e in r['sessions_excluded']:
        L.append(f"- {e['video_id']} ({e['split']}, {e['label']}): {e['exclusion_reason']}")
    L.append('\n## Missing values\n')
    L.append('Per-rep missing shares follow the app\'s per-view rules (front view measures no trunk/hip-angle/heel values; side view measures only the near side; heel values need clear foot landmarks):\n')
    for view, m in r['rep_missing_share_by_view'].items():
        L.append(f"- {view}: " + ', '.join(f'{k} {v:.0%}' for k, v in m.items()))
    L.append('\nMissing session features among included sessions, counted only within the view each feature belongs to: '
             + (', '.join(f'{k}: {v}' for k, v in r['included_feature_missing_counts'].items()) or 'none') + '.\n')
    L.append('## Annotation workflow for repetition labels (not done; needed for a rep-level model)\n')
    L.append('- Template: `data/annotations/rep_annotations_template.csv` (one row per front/side rep, with video file and frame range).')
    L.append('- Guide: `data/annotations/ANNOTATION_GUIDE.md`. Two reviewers per rep are recommended; only agreed labels should be used.')
    L.append('- Until it is filled, the model works at the session level only.\n')
    return '\n'.join(L)


def main() -> int:
    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    report, sessions = readiness()
    sessions.to_csv(PROCESSED / 'session_features.csv', index=False)
    (EVAL_DIR / 'dataset_readiness.json').write_text(json.dumps(report, indent=2, default=str), encoding='utf-8')
    (EVAL_DIR / 'DATASET_READINESS_REPORT.md').write_text(write_markdown(report), encoding='utf-8')
    print(json.dumps({k: report[k] for k in ('sessions_front_side', 'sessions_included', 'included_counts_by_split',
                                              'rep_labels_verified', 'annotation_rows_filled', 'near_duplicate_pairs')}, indent=1))
    return 0


if __name__ == '__main__':
    sys.exit(main())
