r"""Steps 3-4: consolidate annotations, measure agreement, export labels, write the dataset report.

  ml\.venv\Scripts\python -m annotation.export          (from the project root)

Reads the queue and every annotator's label file, and writes data/annotations/export/:
  rep_labels.csv / rep_labels.json   one record per review item: final label (only when it is
                                     trustworthy: agreed, adjudicated, or single where no second
                                     review is planned) plus review status and all annotators
  disagreements.csv                  items where independent annotators differ (to adjudicate)
  agreement.json                     pairwise agreement (form label, each fault, boundary)
  ANNOTATION_REPORT.md / annotation_report.json   counts from the actual files, nothing else

Every number comes from the label files. With no annotations, the report says 0.
"""
from __future__ import annotations

import argparse
import itertools
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from .config import EXPORT_DIR, FAULT_LABELS, FORM_LABELS, LABELS_DIR, NO_FAULT, NO_LABEL_BOUNDARIES, QUEUE_CSV
from .store import adjudications, all_annotators, load_queue

# review_status values
UNLABELLED = 'unlabelled'
AWAITING_SECOND = 'awaiting_second_review'
SINGLE = 'single_annotation'
AGREED = 'agreed'
DISAGREEMENT = 'disagreement'
RESOLVED = 'resolved'


def label_key(r: dict) -> tuple:
    return (r['boundary'], r.get('form_label'), tuple(r.get('faults') or []))


def differing_fields(recs: list[dict]) -> list[str]:
    out = []
    if len({r['boundary'] for r in recs}) > 1:
        out.append('boundary')
    if len({r.get('form_label') for r in recs}) > 1:
        out.append('form_label')
    for f in FAULT_LABELS:
        if len({f in (r.get('faults') or []) for r in recs}) > 1:
            out.append(f'fault:{f}')
    return out


def consolidate(queue: pd.DataFrame, annotators: dict[str, dict[str, dict]], adjud: dict[str, dict]) -> tuple[list[dict], list[dict]]:
    final, disagreements = [], []
    for q in queue.to_dict('records'):
        uid = q['rep_uid']
        recs = [r for a in sorted(annotators) if (r := annotators[a].get(uid))]
        chosen, status, diff = None, UNLABELLED, []
        if uid in adjud:
            chosen, status = adjud[uid], RESOLVED
            diff = differing_fields(recs) if len(recs) > 1 else []
        elif len(recs) == 1:
            if bool(q['second_review']):
                status = AWAITING_SECOND
            else:
                chosen, status = recs[0], SINGLE
        elif len(recs) > 1:
            if len({label_key(r) for r in recs}) == 1:
                chosen, status = recs[0], AGREED
            else:
                status = DISAGREEMENT
                diff = differing_fields(recs)
                disagreements.append({'rep_uid': uid, 'participant_id': q['participant_id'], 'video_id': q['video_id'],
                                      'view': q['view'], 'rep_number': int(q['rep_number']), 'differs_in': ';'.join(diff),
                                      **{f'{r["annotator_id"]}': f"{r['boundary']}|{r.get('form_label') or '-'}|{','.join(r.get('faults') or []) or '-'}" for r in recs}})
        adjusted = chosen is not None and chosen['boundary'] == 'adjusted'
        final.append({
            'rep_uid': uid,
            'participant_id': q['participant_id'],
            'video_id': q['video_id'],
            'view': q['view'],
            'split': q['split'],
            'rep_number': int(q['rep_number']),
            'detection': q['detection'],
            'start_ms': chosen['start_ms_adjusted'] if adjusted else float(q['start_ms']),
            'end_ms': chosen['end_ms_adjusted'] if adjusted else float(q['end_ms']),
            'boundary': chosen['boundary'] if chosen else None,
            'form_label': chosen.get('form_label') if chosen else None,
            'fault_labels': list(chosen.get('faults') or []) if chosen else [],
            'annotator_ids': [r['annotator_id'] for r in recs],
            'adjudicator_id': adjud[uid]['adjudicator_id'] if uid in adjud else None,
            'review_status': status,
            'second_review_planned': bool(q['second_review']),
            'disagreement_fields': diff,
            'annotation_notes': ' | '.join(f"{r['annotator_id']}: {r['notes']}" for r in recs if r.get('notes'))
                                + (f" | resolution: {adjud[uid]['resolution_note']}" if uid in adjud else ''),
        })
    return final, disagreements


def agreement(annotators: dict[str, dict[str, dict]]) -> list[dict]:
    from sklearn.metrics import cohen_kappa_score
    out = []
    for a, b in itertools.combinations(sorted(annotators), 2):
        common = sorted(set(annotators[a]) & set(annotators[b]))
        if not common:
            continue
        ra, rb = [annotators[a][u] for u in common], [annotators[b][u] for u in common]
        both = [(x, y) for x, y in zip(ra, rb) if x['boundary'] not in NO_LABEL_BOUNDARIES and y['boundary'] not in NO_LABEL_BOUNDARIES]
        res = {'annotators': [a, b], 'items_in_common': len(common),
               'boundary_agreement': sum(x['boundary'] == y['boundary'] for x, y in zip(ra, rb)) / len(common),
               'items_both_labelled': len(both)}
        if both:
            fa, fb = [x['form_label'] for x, _ in both], [y['form_label'] for _, y in both]
            res['form_agreement'] = sum(x == y for x, y in zip(fa, fb)) / len(both)
            res['form_cohen_kappa'] = float(cohen_kappa_score(fa, fb)) if len(set(fa) | set(fb)) > 1 else None
            res['fault_agreement'] = {f: sum((f in x['faults']) == (f in y['faults']) for x, y in both) / len(both) for f in FAULT_LABELS}
        out.append(res)
    return out


def report(final: list[dict], disagreements: list[dict], agree: list[dict], annotators: dict) -> dict:
    df = pd.DataFrame(final)
    labelled_any = df[df.annotator_ids.map(len) > 0]
    usable = df[df.form_label.notna()]
    not_rep = df[df.boundary == 'not_a_rep']
    incomplete = df[df.boundary == 'incomplete_rep']
    faults = pd.Series([f for fl in usable.fault_labels for f in fl], dtype=object)
    return {
        'generated_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'annotators': {a: len(r) for a, r in annotators.items()},
        'videos_in_queue': int(df.video_id.nunique()),
        'videos_reviewed': int(labelled_any.video_id.nunique()),
        'repetitions_detected': {'total_review_items': int(len(df)), **df.groupby('detection').size().astype(int).to_dict()},
        'items_with_any_annotation': int(len(labelled_any)),
        'items_with_final_label': int(len(usable)),
        'items_marked_not_a_rep': int(len(not_rep)),
        'items_marked_incomplete_rep': int(len(incomplete)),
        'complete_shallow_reps': int(usable.fault_labels.map(lambda f: 'insufficient_depth' in f).where(usable.detection == 'shallow', False).sum()),
        'review_status': df.review_status.value_counts().astype(int).to_dict(),
        'uncertain_repetitions': int((usable.form_label == 'uncertain').sum()),
        'form_label_counts': {k: int((usable.form_label == k).sum()) for k in FORM_LABELS},
        'fault_counts': {k: int((faults == k).sum()) for k in FAULT_LABELS},
        'multi_fault_repetitions': int((usable.fault_labels.map(lambda f: len([x for x in f if x != NO_FAULT])) > 1).sum()),
        'view_distribution_final_labels': usable.groupby('view').size().astype(int).to_dict(),
        'form_by_view': {v: {k: int((g.form_label == k).sum()) for k in FORM_LABELS} for v, g in usable.groupby('view')},
        'split_distribution_final_labels': usable.groupby('split').size().astype(int).to_dict(),
        'disagreements_open': int((df.review_status == DISAGREEMENT).sum()),
        'disagreements_resolved': int((df.review_status == RESOLVED).sum()),
        'agreement': agree,
    }


def write_markdown(r: dict) -> str:
    L = ['# Rep-level annotation report', '',
         f"Generated {r['generated_utc']} by `annotation/export.py` from the label files in `data/annotations/labels/`. "
         'Every number below is counted from those files.', '']
    if r['items_with_any_annotation'] == 0:
        L += ['**No repetitions have been annotated yet.** Hand-labelling has not started; all label counts are 0.', '']
    L += ['## Coverage', '',
          f"- Annotators: {', '.join(f'{a} ({n})' for a, n in r['annotators'].items()) or 'none'}",
          f"- Videos reviewed: {r['videos_reviewed']} of {r['videos_in_queue']}",
          f"- Review items detected: {r['repetitions_detected']['total_review_items']} "
          f"(counted reps {r['repetitions_detected'].get('counted', 0)}, shallow candidates {r['repetitions_detected'].get('shallow', 0)}, "
          f"cancelled candidates {r['repetitions_detected'].get('cancelled', 0)})",
          f"- Items with at least one annotation: {r['items_with_any_annotation']}",
          f"- Items with a final label: {r['items_with_final_label']}",
          f"- Items marked \"not a squat movement\": {r['items_marked_not_a_rep']}",
          f"- Items marked \"incomplete / interrupted squat\": {r['items_marked_incomplete_rep']}",
          f"- Shallow candidates confirmed as complete reps with insufficient depth: {r['complete_shallow_reps']}",
          f"- Uncertain / unclassifiable repetitions: {r['uncertain_repetitions']}", '',
          '## Review status', '', '| Status | Items |', '|---|---|']
    L += [f'| {k} | {v} |' for k, v in r['review_status'].items()]
    L += ['', '## Form labels (final labels only)', '', '| Label | Reps |', '|---|---|']
    L += [f'| {FORM_LABELS[k]} | {v} |' for k, v in r['form_label_counts'].items()]
    L += ['', '## Fault distribution (a rep can have several)', '', '| Fault | Reps |', '|---|---|']
    L += [f'| {FAULT_LABELS[k]} | {v} |' for k, v in r['fault_counts'].items()]
    L += [f"\nReps with more than one fault: {r['multi_fault_repetitions']}", '', '## Camera view', '']
    L += [f'- {v}: {n} final labels ({", ".join(f"{FORM_LABELS[k]} {c}" for k, c in r["form_by_view"].get(v, {}).items())})'
          for v, n in r['view_distribution_final_labels'].items()] or ['- none yet']
    L += ['', '## Disagreements', '', f"- Open: {r['disagreements_open']}", f"- Resolved by adjudication: {r['disagreements_resolved']}", '']
    if r['agreement']:
        L += ['| Annotators | Items in common | Form agreement | Cohen\'s kappa (form) | Boundary agreement |', '|---|---|---|---|---|']
        for a in r['agreement']:
            k = a.get('form_cohen_kappa')
            L.append(f"| {' / '.join(a['annotators'])} | {a['items_in_common']} | {a.get('form_agreement', 0):.0%} | "
                     f"{'n/a' if k is None else f'{k:.2f}'} | {a['boundary_agreement']:.0%} |")
    else:
        L.append('No item has been labelled by two annotators yet, so agreement cannot be measured.')
    return '\n'.join(L) + '\n'


def run(queue_csv: Path = QUEUE_CSV, labels_dir: Path = LABELS_DIR, out_dir: Path = EXPORT_DIR) -> dict:
    queue = load_queue(queue_csv)
    annotators = all_annotators(labels_dir)
    adjud = adjudications(labels_dir)
    final, dis = consolidate(queue, annotators, adjud)
    agree = agreement(annotators)
    rep = report(final, dis, agree, annotators)
    out_dir.mkdir(parents=True, exist_ok=True)
    df = pd.DataFrame(final)
    csv = df.copy()
    for c in ('fault_labels', 'annotator_ids', 'disagreement_fields'):
        csv[c] = csv[c].map(';'.join)
    csv.to_csv(out_dir / 'rep_labels.csv', index=False)
    (out_dir / 'rep_labels.json').write_text(json.dumps(final, indent=1), encoding='utf-8')
    pd.DataFrame(dis, columns=['rep_uid', 'participant_id', 'video_id', 'view', 'rep_number', 'differs_in'] if not dis else None).to_csv(out_dir / 'disagreements.csv', index=False)
    (out_dir / 'agreement.json').write_text(json.dumps(agree, indent=1), encoding='utf-8')
    (out_dir / 'annotation_report.json').write_text(json.dumps(rep, indent=1), encoding='utf-8')
    (out_dir / 'ANNOTATION_REPORT.md').write_text(write_markdown(rep), encoding='utf-8')
    return rep


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--queue', type=Path, default=QUEUE_CSV)
    ap.add_argument('--labels-dir', type=Path, default=LABELS_DIR)
    ap.add_argument('--out-dir', type=Path, default=EXPORT_DIR)
    a = ap.parse_args(argv)
    rep = run(a.queue, a.labels_dir, a.out_dir)
    print(json.dumps({k: rep[k] for k in ('videos_reviewed', 'repetitions_detected', 'items_with_any_annotation',
                                          'items_with_final_label', 'review_status', 'disagreements_open')}, indent=1))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
