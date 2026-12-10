r"""Calibration agreement report: run it after BOTH annotators have finished the calibration batch.

  ml\.venv\Scripts\python -m annotation.calibration_report --annotators A1,A2

Reads data/annotations/calibration/labels/ (never writes there) and writes
data/annotations/calibration/export/:
  CALIBRATION_AGREEMENT_REPORT.md / calibration_agreement.json
      completion, movement-status agreement, form-label agreement with Cohen's kappa and a
      confusion table, per-fault agreement (with kappa), uncertain counts, shallow-rule check
  calibration_disagreements.csv     every item where the two annotators differ
  calibration_key.csv               why each movement was picked, ONLY when both have labelled
                                    all items (so it cannot be seen before both submissions)
Numbers come only from the saved labels. Nothing is labelled or changed here.
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
from sklearn.metrics import cohen_kappa_score

from .calibration_batch import CAL_DIR, CAL_EXPORT, CAL_KEY, CAL_QUEUE, build
from .config import BOUNDARY_LABELS, FAULT_LABELS, FORM_LABELS, NO_LABEL_BOUNDARIES
from .store import all_annotators, check_annotator, load_queue

COMPLETE = ('ok', 'adjusted')


def kappa(a: list, b: list) -> float | None:
    if not a or len(set(a) | set(b)) < 2:
        return None  # undefined when only one category was ever used
    return round(float(cohen_kappa_score(a, b)), 3)


def movement(r: dict) -> str:  # movement status without the boundary-adjustment detail
    return 'complete' if r['boundary'] in COMPLETE else r['boundary']


def report(queue_csv: Path, labels_dir: Path, pair: tuple[str, str]) -> tuple[dict, pd.DataFrame]:
    q = load_queue(queue_csv)
    uids = list(q.rep_uid)
    rows = q.set_index('rep_uid')
    ann = all_annotators(labels_dir)
    a1, a2 = pair
    r1, r2 = ann.get(a1, {}), ann.get(a2, {})
    done = {a: sum(u in ann.get(a, {}) for u in uids) for a in pair}
    complete = all(v == len(uids) for v in done.values())
    both = [u for u in uids if u in r1 and u in r2]
    out = {'generated_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'labels_dir': str(labels_dir),
           'items': len(uids), 'annotators': list(pair), 'labelled': done, 'both_finished': complete,
           'other_label_files': sorted(set(ann) - set(pair)), 'items_labelled_by_both': len(both)}

    # movement status (separate from form quality)
    m1, m2 = [movement(r1[u]) for u in both], [movement(r2[u]) for u in both]
    out['movement_status'] = {
        'agreement': round(sum(x == y for x, y in zip(m1, m2)) / len(both), 3) if both else None,
        'cohen_kappa': kappa(m1, m2),
        'counts': {a: pd.Series(m).value_counts().to_dict() for a, m in ((a1, m1), (a2, m2))},
    }
    # form quality and faults: items both annotators called a complete repetition
    cc = [u for u in both if r1[u]['boundary'] in COMPLETE and r2[u]['boundary'] in COMPLETE]
    f1, f2 = [r1[u]['form_label'] for u in cc], [r2[u]['form_label'] for u in cc]
    conf = pd.crosstab(pd.Series(f1, name=a1), pd.Series(f2, name=a2)).reindex(index=list(FORM_LABELS), columns=list(FORM_LABELS), fill_value=0)
    out['form'] = {'items_both_complete': len(cc),
                   'agreement': round(sum(x == y for x, y in zip(f1, f2)) / len(cc), 3) if cc else None,
                   'cohen_kappa': kappa(f1, f2), 'confusion': {k: {c: int(v) for c, v in row.items()} for k, row in conf.iterrows()},
                   'uncertain': {a1: f1.count('uncertain'), a2: f2.count('uncertain')}}
    faults = {}
    for f in FAULT_LABELS:
        x = [f in r1[u]['faults'] for u in cc]
        y = [f in r2[u]['faults'] for u in cc]
        faults[f] = {'ticked_by': {a1: sum(x), a2: sum(y)}, 'both_ticked': sum(i and j for i, j in zip(x, y)),
                     'agreement': round(sum(i == j for i, j in zip(x, y)) / len(cc), 3) if cc else None,
                     'cohen_kappa': kappa(x, y)}
    out['faults'] = faults
    # guide rule check: complete reps from "shallow" detector candidates without insufficient_depth (for discussion)
    out['shallow_rule_check'] = [{'rep_uid': u, 'annotator': a} for a, r in ((a1, r1), (a2, r2)) for u in uids
                                 if u in r and rows.at[u, 'detection'] == 'shallow' and r[u]['boundary'] in COMPLETE
                                 and 'insufficient_depth' not in r[u]['faults']]

    dis = []
    for u in both:
        x, y = r1[u], r2[u]
        diff = (['movement_status'] if movement(x) != movement(y) else []) + \
               (['boundary_adjustment'] if movement(x) == movement(y) == 'complete' and x['boundary'] != y['boundary'] else []) + \
               (['form'] if x.get('form_label') != y.get('form_label') else []) + \
               [f'fault:{f}' for f in FAULT_LABELS if (f in x['faults']) != (f in y['faults'])]
        if diff:
            fmt = lambda r: f"{BOUNDARY_LABELS[r['boundary']].split(':')[0].split(',')[0]} | {r.get('form_label') or '-'} | {', '.join(r['faults']) or '-'}"  # noqa: E731
            dis.append({'rep_uid': u, 'participant_id': rows.at[u, 'participant_id'], 'video_id': rows.at[u, 'video_id'],
                        'view': rows.at[u, 'view'], 'detection': rows.at[u, 'detection'], 'differs_in': '; '.join(diff),
                        a1: fmt(x), a2: fmt(y), f'{a1}_notes': x.get('notes', ''), f'{a2}_notes': y.get('notes', '')})
    out['disagreements'] = len(dis)
    return out, pd.DataFrame(dis)


def markdown(r: dict, dis: pd.DataFrame) -> str:
    a1, a2 = r['annotators']
    pct = lambda v: '-' if v is None else f'{v:.0%}'  # noqa: E731
    kp = lambda v: 'undefined (one category only)' if v is None else f'{v:.2f}'  # noqa: E731
    L = ['# Calibration agreement report', '',
         f"Generated {r['generated_utc']} from `{r['labels_dir']}`. Every number is counted from the two annotators' saved labels.", '']
    if not r['both_finished']:
        L += [f"**Not final: calibration is not finished.** {a1} has labelled {r['labelled'][a1]} of {r['items']}, "
              f"{a2} has labelled {r['labelled'][a2]} of {r['items']}. The selection key stays hidden until both finish.", '']
    else:
        L += [f"Both annotators labelled all {r['items']} movements. The selection key is now in `calibration_key.csv`.", '']
    if r['other_label_files']:
        L += [f"Note: other label files in the folder were ignored: {', '.join(r['other_label_files'])}.", '']
    ms, fm = r['movement_status'], r['form']
    L += ['## Movement status', '', f"Items labelled by both: {r['items_labelled_by_both']}. Agreement {pct(ms['agreement'])}, Cohen's kappa {kp(ms['cohen_kappa'])}.", '',
          '| Status | ' + a1 + ' | ' + a2 + ' |', '|---|---|---|']
    for s in ('complete', *NO_LABEL_BOUNDARIES):
        L.append(f"| {s} | {ms['counts'][a1].get(s, 0)} | {ms['counts'][a2].get(s, 0)} |")
    L += ['', '## Form quality', '', f"Items both called a complete repetition: {fm['items_both_complete']}. "
          f"Agreement {pct(fm['agreement'])}, **Cohen's kappa {kp(fm['cohen_kappa'])}**. "
          f"Uncertain: {a1} {fm['uncertain'][a1]}, {a2} {fm['uncertain'][a2]}.", '',
          f'| {a1} ↓ / {a2} → | ' + ' | '.join(FORM_LABELS) + ' |', '|---|' + '---|' * len(FORM_LABELS)]
    L += [f'| {k} | ' + ' | '.join(str(v[c]) for c in FORM_LABELS) + ' |' for k, v in fm['confusion'].items()]
    L += ['', '## Faults (items both called complete)', '', f'| Fault | Ticked by {a1} | Ticked by {a2} | Both | Agreement | Kappa |', '|---|---|---|---|---|---|']
    L += [f"| {f} | {v['ticked_by'][a1]} | {v['ticked_by'][a2]} | {v['both_ticked']} | {pct(v['agreement'])} | {kp(v['cohen_kappa'])} |" for f, v in r['faults'].items()]
    L += ['', 'With about 36 items, kappa values are rough: one changed item can move them by 0.05 to 0.1.', '',
          '## Shallow-rule check', '', 'Complete repetitions from "shallow" candidates without *Insufficient squat depth* (the guide says to tick it when the depth is visibly too shallow; discuss these):', '']
    L += [f"- {x['rep_uid']} ({x['annotator']})" for x in r['shallow_rule_check']] or ['- none']
    L += ['', f"## Disagreements ({r['disagreements']})", '']
    if dis.empty:
        L.append('None.')
    else:
        L += [f'| Movement | View | Differs in | {a1} | {a2} |', '|---|---|---|---|---|']
        L += [f"| {d.rep_uid} | {d.view} | {d.differs_in} | {d[a1]} | {d[a2]} |" for _, d in dis.iterrows()]
    return '\n'.join(L) + '\n'


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--annotators', required=True, help='the two annotator IDs, comma-separated, e.g. A1,A2')
    ap.add_argument('--queue', type=Path, default=CAL_QUEUE)
    ap.add_argument('--labels-dir', type=Path, default=CAL_DIR / 'labels')
    ap.add_argument('--out-dir', type=Path, default=CAL_EXPORT)
    a = ap.parse_args(argv)
    pair = tuple(check_annotator(x.strip()) for x in a.annotators.split(','))
    if len(pair) != 2 or pair[0] == pair[1]:
        ap.error('give exactly two different annotator IDs')
    r, dis = report(a.queue, a.labels_dir, pair)
    a.out_dir.mkdir(parents=True, exist_ok=True)
    (a.out_dir / 'calibration_agreement.json').write_text(json.dumps(r, indent=1, default=str), encoding='utf-8')
    (a.out_dir / 'CALIBRATION_AGREEMENT_REPORT.md').write_text(markdown(r, dis), encoding='utf-8')
    dis.to_csv(a.out_dir / 'calibration_disagreements.csv', index=False)
    key_path = a.out_dir / CAL_KEY.name
    if r['both_finished']:
        _, key = build()
        key[key.rep_uid.isin(load_queue(a.queue).rep_uid)].to_csv(key_path, index=False)
    print(json.dumps({k: r[k] for k in ('labelled', 'both_finished', 'disagreements')}, indent=1))
    print('form kappa:', r['form']['cohen_kappa'], '| key written' if r['both_finished'] else '| key still hidden (not both finished)')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
