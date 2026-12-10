r"""Annotation progress report: completed, pending and uncertain items, from the label files only.

  ml\.venv\Scripts\python -m annotation.progress                     (main queue)
  ml\.venv\Scripts\python -m annotation.progress --queue data/annotations/calibration/calibration_queue.csv ^
      --labels-dir data/annotations/calibration/labels --out-dir data/annotations/calibration/export

Writes PROGRESS_REPORT.md and progress.json to --out-dir. It reads labels; it never writes them.
  completed  = has a final label (single where no second review is planned, agreed, or resolved)
  pending    = unlabelled, awaiting its second review, or in open disagreement
  uncertain  = final form label "uncertain" (a completed item), plus, per annotator, their own uncertain labels
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from .config import EXPORT_DIR, LABELS_DIR, NO_LABEL_BOUNDARIES, QUEUE_CSV
from .export import AGREED, AWAITING_SECOND, DISAGREEMENT, RESOLVED, SINGLE, UNLABELLED, consolidate
from .store import adjudications, all_annotators, load_queue

DONE = (SINGLE, AGREED, RESOLVED)


def progress(queue_csv: Path, labels_dir: Path) -> dict:
    queue = load_queue(queue_csv)
    ann = all_annotators(labels_dir)
    final, _ = consolidate(queue, ann, adjudications(labels_dir))
    df = pd.DataFrame(final)
    df['completed'] = df.review_status.isin(DONE)
    df['uncertain'] = df.completed & (df.form_label == 'uncertain')
    df['no_label_movement'] = df.completed & df.boundary.isin(NO_LABEL_BOUNDARIES)

    def block(g: pd.DataFrame) -> dict:
        return {'items': int(len(g)), 'completed': int(g.completed.sum()), 'pending': int((~g.completed).sum()),
                'uncertain': int(g.uncertain.sum()), 'incomplete_or_not_a_rep': int(g.no_label_movement.sum())}

    status = {s: int((df.review_status == s).sum()) for s in (UNLABELLED, AWAITING_SECOND, DISAGREEMENT, SINGLE, AGREED, RESOLVED)}
    per_annot = {}
    for a, recs in sorted(ann.items()):
        rs = [r for u, r in recs.items() if u in set(df.rep_uid)]
        per_annot[a] = {'labelled': len(rs), 'uncertain': sum(r.get('form_label') == 'uncertain' for r in rs),
                        'incomplete_rep': sum(r['boundary'] == 'incomplete_rep' for r in rs),
                        'not_a_rep': sum(r['boundary'] == 'not_a_rep' for r in rs),
                        'last_saved_utc': max((r['updated_utc'] for r in rs), default=None)}
    return {
        'generated_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'queue': str(queue_csv), 'labels_dir': str(labels_dir),
        'overall': block(df), 'review_status': status,
        'by_view': {k: block(g) for k, g in df.groupby('view')},
        'by_split': {k: block(g) for k, g in df.groupby('split')},
        'by_detection': {k: block(g) for k, g in df.groupby('detection')},
        'videos_fully_completed': int(df.groupby('video_id').completed.all().sum()), 'videos': int(df.video_id.nunique()),
        'per_annotator': per_annot,
        'pending_items': df.loc[~df.completed, ['rep_uid', 'review_status']].to_dict('records'),
    }


def markdown(p: dict) -> str:
    def table(title, d):
        rows = [f'### {title}', '', '| | Items | Completed | Pending | Uncertain | Incomplete / not a squat |', '|---|---|---|---|---|---|']
        rows += [f"| {k} | {v['items']} | {v['completed']} | {v['pending']} | {v['uncertain']} | {v['incomplete_or_not_a_rep']} |" for k, v in d.items()]
        return rows + ['']
    o = p['overall']
    lines = ['# Annotation progress report', '',
             f"Generated {p['generated_utc']} from `{p['labels_dir']}` (queue `{p['queue']}`). Counts come only from saved label files.", '']
    if not p['per_annotator']:
        lines += ['**No repetitions have been annotated yet.**', '']
    lines += [f"- Completed (final label): **{o['completed']} of {o['items']}**",
              f"- Pending: {o['pending']} (unlabelled {p['review_status'][UNLABELLED]}, awaiting second review "
              f"{p['review_status'][AWAITING_SECOND]}, open disagreements {p['review_status'][DISAGREEMENT]})",
              f"- Uncertain / unclassifiable (completed items): {o['uncertain']}",
              f"- Videos fully completed: {p['videos_fully_completed']} of {p['videos']}", '']
    lines += table('By view', p['by_view']) + table('By split', p['by_split']) + table('By detector type', p['by_detection'])
    lines += ['### Per annotator', '', '| Annotator | Labelled | Uncertain | Incomplete | Not a squat | Last saved (UTC) |', '|---|---|---|---|---|---|']
    lines += [f"| {a} | {v['labelled']} | {v['uncertain']} | {v['incomplete_rep']} | {v['not_a_rep']} | {v['last_saved_utc'] or '-'} |"
              for a, v in p['per_annotator'].items()] or ['| (none) | 0 | 0 | 0 | 0 | - |']
    return '\n'.join(lines) + '\n'


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--queue', type=Path, default=QUEUE_CSV)
    ap.add_argument('--labels-dir', type=Path, default=LABELS_DIR)
    ap.add_argument('--out-dir', type=Path, default=EXPORT_DIR)
    a = ap.parse_args(argv)
    p = progress(a.queue, a.labels_dir)
    a.out_dir.mkdir(parents=True, exist_ok=True)
    (a.out_dir / 'progress.json').write_text(json.dumps(p, indent=1), encoding='utf-8')
    (a.out_dir / 'PROGRESS_REPORT.md').write_text(markdown(p), encoding='utf-8')
    print(json.dumps({'overall': p['overall'], 'review_status': p['review_status']}, indent=1))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
