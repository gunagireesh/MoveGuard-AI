r"""Export the label schema (and a frozen copy of the guide) after calibration.

  ml\.venv\Scripts\python -m annotation.schema                         (draft, any time)
  ml\.venv\Scripts\python -m annotation.schema --agreed --version 1.0 --agreed-by "A1,A2"
                                                                        (only after calibration is agreed)

Writes data/annotations/schema/label_schema_v<version>.json from annotation/config.py, the
export record fields, and a copy of REP_ANNOTATION_GUIDE.md stamped with the same version and
status. A draft never overwrites an agreed version.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone

from .config import (ANNOTATIONS, BOUNDARY_LABELS, DETECTION_TYPES, FAULT_LABELS, FORM_LABELS, HARD_TO_SEE, NO_FAULT,
                     NO_LABEL_BOUNDARIES)

SCHEMA_DIR = ANNOTATIONS / 'schema'
GUIDE = ANNOTATIONS / 'REP_ANNOTATION_GUIDE.md'
EXPORT_FIELDS = {
    'rep_uid': 'unique movement id: <video_id>_m<NN>', 'participant_id': 'original dataset participant id',
    'video_id': 'original dataset video id', 'view': 'front | side', 'split': 'train | val | test (participant-wise)',
    'rep_number': 'movement number in time order within the video', 'detection': 'counted | shallow | cancelled (rep counter)',
    'start_ms': 'start of the movement in the original video (annotator correction if any)', 'end_ms': 'end (exclusive)',
    'boundary': 'see boundary_labels', 'form_label': 'see form_labels; empty for incomplete_rep / not_a_rep and for pending items',
    'fault_labels': 'zero or more of fault_labels (";" in CSV, list in JSON)', 'annotator_ids': 'annotators who labelled it',
    'adjudicator_id': 'who resolved a disagreement', 'review_status': 'unlabelled | awaiting_second_review | single_annotation | agreed | disagreement | resolved',
    'second_review_planned': 'true if a blind second annotation is required', 'disagreement_fields': 'fields the annotators differed on',
    'annotation_notes': 'free-text notes of each annotator, and the resolution note',
}
RULES = [
    'Exactly one form label for a complete repetition (boundary ok or adjusted).',
    'incomplete_rep and not_a_rep carry no form label and no faults.',
    'A complete but shallow repetition is a complete repetition: label form, and tick insufficient_depth if visible.',
    'good cannot carry a fault. no_observed_fault cannot be combined with another fault.',
    'Faults are optional: tick only what the clip shows. Unticked does not mean absent.',
    'adjusted requires start_ms_adjusted < end_ms_adjusted.',
    'Labels describe observable movement only; no clinical or diagnostic terms.',
]


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--version', default='1.0')
    ap.add_argument('--agreed', action='store_true', help='mark as agreed after calibration')
    ap.add_argument('--agreed-by', default='')
    a = ap.parse_args(argv)
    if a.agreed and not a.agreed_by.strip():
        ap.error('--agreed needs --agreed-by (the annotators who agreed)')
    status = 'agreed' if a.agreed else 'draft (pending calibration)'
    SCHEMA_DIR.mkdir(parents=True, exist_ok=True)
    out = SCHEMA_DIR / f'label_schema_v{a.version}.json'
    if out.exists() and not a.agreed and json.loads(out.read_text(encoding='utf-8')).get('status') == 'agreed':
        ap.error(f'{out.name} is already agreed; use a new --version for a draft')
    guide = GUIDE.read_text(encoding='utf-8')
    guide_name = f'REP_ANNOTATION_GUIDE_v{a.version}.md'
    stamp = f'> Guide version {a.version}, status: **{status}**' + (f', agreed by {a.agreed_by}' if a.agreed else '') + \
        f", frozen {datetime.now(timezone.utc).date()}.\n\n"
    (SCHEMA_DIR / guide_name).write_text(stamp + guide, encoding='utf-8')
    schema = {
        'schema_version': a.version, 'status': status, 'agreed_by': a.agreed_by or None,
        'generated_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'guide_file': guide_name, 'guide_sha256': hashlib.sha256(guide.encode()).hexdigest(),
        'boundary_labels': BOUNDARY_LABELS, 'no_label_boundaries': list(NO_LABEL_BOUNDARIES),
        'form_labels': FORM_LABELS, 'fault_labels': FAULT_LABELS, 'exclusive_fault': NO_FAULT,
        'view_hints': HARD_TO_SEE, 'detection_types': DETECTION_TYPES, 'rules': RULES, 'export_fields': EXPORT_FIELDS,
    }
    out.write_text(json.dumps(schema, indent=1, ensure_ascii=False), encoding='utf-8')
    print(f'{status}: {out} and {SCHEMA_DIR / guide_name}')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
