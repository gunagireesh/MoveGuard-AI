r"""Reading, validating and saving annotation records.

Storage: data/annotations/labels/<annotator_id>.json, one file per annotator, holding
{"annotator_id": ..., "records": {rep_uid: record}}. Adjudications (final decisions on
disagreements) are in data/annotations/labels/adjudications.json with the same shape.
Files are written atomically (temp file + rename), so a crash never leaves half a file.
"""
from __future__ import annotations

import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from .config import (ADJUDICATIONS, ANNOTATOR_RE, BOUNDARY_LABELS, FAULT_LABELS, FORM_LABELS, LABELS_DIR, NO_FAULT, NO_LABEL_BOUNDARIES,
                     QUEUE_CSV, REVIEW_PASSES)


class ValidationError(ValueError):
    pass


class LockedError(ValidationError):
    """A saved label that may not be changed (blind calibration: originals are kept as first saved)."""


def load_queue(path: Path = QUEUE_CSV) -> pd.DataFrame:
    q = pd.read_csv(path, dtype={'counter_rep_index': 'Int64'})
    return q


def now_utc() -> str:
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def check_annotator(annotator_id: str) -> str:
    if not isinstance(annotator_id, str) or not ANNOTATOR_RE.match(annotator_id) or annotator_id.lower() == 'adjudications':
        raise ValidationError('annotator ID: 1-32 letters, digits, "_" or "-"')
    return annotator_id


def validate(rec: dict, queue_row: dict | None) -> dict:
    """Return a clean record or raise ValidationError. Never fills in a label the annotator did not give."""
    if queue_row is None:
        raise ValidationError(f"unknown rep_uid: {rec.get('rep_uid')}")
    boundary = rec.get('boundary')
    if boundary not in BOUNDARY_LABELS:
        raise ValidationError('boundary must be one of ' + ', '.join(BOUNDARY_LABELS))
    form = rec.get('form_label')
    faults = rec.get('faults') or []
    if not isinstance(faults, list) or any(f not in FAULT_LABELS for f in faults) or len(set(faults)) != len(faults):
        raise ValidationError('faults must be a list of distinct values from ' + ', '.join(FAULT_LABELS))
    if boundary in NO_LABEL_BOUNDARIES:
        if form is not None or faults:
            raise ValidationError('an incomplete or non-squat movement has no form or fault labels')
    else:
        if form not in FORM_LABELS:
            raise ValidationError('form_label must be one of ' + ', '.join(FORM_LABELS))
        if NO_FAULT in faults and len(faults) > 1:
            raise ValidationError('"No observed fault" cannot be combined with a fault')
        if form == 'good' and any(f != NO_FAULT for f in faults):
            raise ValidationError('"Good form" cannot have a fault; use "Needs attention" or "Uncertain"')
    start, end = queue_row['start_ms'], queue_row['end_ms']
    adj_start, adj_end = rec.get('start_ms_adjusted'), rec.get('end_ms_adjusted')
    if boundary == 'adjusted':
        try:
            adj_start, adj_end = float(adj_start), float(adj_end)
        except (TypeError, ValueError):
            raise ValidationError('adjusted boundaries need a start and end time') from None
        if not 0 <= adj_start < adj_end:
            raise ValidationError('adjusted start must be before adjusted end')
    else:
        adj_start = adj_end = None
    rp = rec.get('review_pass', 'primary')
    if rp not in REVIEW_PASSES:
        raise ValidationError('review_pass must be primary or second')
    notes = str(rec.get('notes') or '')[:2000]
    return {
        'rep_uid': queue_row['rep_uid'], 'participant_id': queue_row['participant_id'], 'video_id': queue_row['video_id'],
        'view': queue_row['view'], 'rep_number': int(queue_row['rep_number']), 'detection': queue_row['detection'],
        'start_ms': float(start), 'end_ms': float(end), 'start_ms_adjusted': adj_start, 'end_ms_adjusted': adj_end,
        'boundary': boundary, 'form_label': form if boundary not in NO_LABEL_BOUNDARIES else None,
        'faults': sorted(faults, key=list(FAULT_LABELS).index), 'review_pass': rp, 'notes': notes,
    }


def _path(labels_dir: Path, name: str) -> Path:
    return labels_dir / name


def read_file(path: Path) -> dict:
    if not path.exists():
        return {'records': {}}
    return json.loads(path.read_text(encoding='utf-8'))


def write_file(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=path.name, suffix='.tmp')
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    os.replace(tmp, path)


def annotator_records(annotator_id: str, labels_dir: Path = LABELS_DIR) -> dict[str, dict]:
    return read_file(_path(labels_dir, f'{check_annotator(annotator_id)}.json')).get('records', {})


def save_record(annotator_id: str, rec: dict, queue_row: dict | None, labels_dir: Path = LABELS_DIR,
                lock_existing: bool = False) -> dict:
    check_annotator(annotator_id)
    clean = validate(rec, queue_row)
    p = _path(labels_dir, f'{annotator_id}.json')
    data = read_file(p)
    old = data.get('records', {}).get(clean['rep_uid'])
    if old and lock_existing:
        raise LockedError('this label is already saved and locked (calibration keeps the original independent label)')
    clean['annotator_id'] = annotator_id
    clean['created_utc'] = old['created_utc'] if old else now_utc()
    clean['updated_utc'] = now_utc()
    data['annotator_id'] = annotator_id
    data.setdefault('records', {})[clean['rep_uid']] = clean
    write_file(p, data)
    return clean


def all_annotators(labels_dir: Path = LABELS_DIR) -> dict[str, dict[str, dict]]:
    out = {}
    if labels_dir.exists():
        for p in sorted(labels_dir.glob('*.json')):
            if p.name == ADJUDICATIONS:
                continue
            out[p.stem] = read_file(p).get('records', {})
    return out


def adjudications(labels_dir: Path = LABELS_DIR) -> dict[str, dict]:
    return read_file(labels_dir / ADJUDICATIONS).get('records', {})


def save_adjudication(adjudicator_id: str, rec: dict, queue_row: dict | None, labels_dir: Path = LABELS_DIR) -> dict:
    check_annotator(adjudicator_id)
    clean = validate(rec, queue_row)
    clean['review_pass'] = 'adjudication'
    clean['adjudicator_id'] = adjudicator_id
    clean['resolution_note'] = str(rec.get('resolution_note') or '')[:2000]
    if not clean['resolution_note'].strip():
        raise ValidationError('a resolution note is required (why this label was chosen)')
    clean['updated_utc'] = now_utc()
    p = labels_dir / ADJUDICATIONS
    data = read_file(p)
    data.setdefault('records', {})[clean['rep_uid']] = clean
    write_file(p, data)
    return clean
