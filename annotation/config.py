r"""Rep-level annotation workflow: paths and the label vocabulary (single source of truth).

The tool, the export, the agreement check and the tests all read the labels from here.
"""
from __future__ import annotations

import re
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATA = PROJECT_ROOT / 'data'
METADATA = DATA / 'metadata'
PROCESSED = DATA / 'processed'
SPLITS = PROCESSED / 'splits'
EXTRACTED = DATA / 'extracted' / 'squats'
ANNOTATIONS = DATA / 'annotations'
QUEUE_CSV = ANNOTATIONS / 'rep_queue.csv'
LABELS_DIR = ANNOTATIONS / 'labels'            # one JSON file per annotator + adjudications.json
ADJUDICATIONS = 'adjudications.json'
EXPORT_DIR = ANNOTATIONS / 'export'
STATIC = Path(__file__).resolve().parent / 'static'

VIEWS = ('front', 'side')  # the app analyses only these views
SEED = 20261210
# Second, independent (blind) review: every rep of the held-out TEST participants (their labels
# will be the final evaluation, so they need the most reliable labels) plus this share of the
# other reps, chosen per video by a fixed hash so the subset never changes between runs.
SECOND_REVIEW_SHARE = 0.20
# Video shown around each rep, so the annotator sees the standing position before and after.
CLIP_PADDING_MS = 400

FORM_LABELS = {
    'good': 'Good form',
    'needs_attention': 'Needs attention',
    'uncertain': 'Uncertain / unclassifiable',
}
FAULT_LABELS = {
    'knees_inward': 'Knees moving inward',
    'insufficient_depth': 'Insufficient squat depth',
    'trunk_lean': 'Excessive forward trunk lean',
    'heel_lift': 'Heel lifting',
    'lr_asymmetry': 'Left-right asymmetry',
    'no_observed_fault': 'No observed fault',
}
NO_FAULT = 'no_observed_fault'
# Faults a single 2D view shows poorly. The tool shows a hint; it does not block the label.
HARD_TO_SEE = {
    'front': {'insufficient_depth': 'Depth is hard to judge from the front.',
              'trunk_lean': 'Forward lean is hard to judge from the front.'},
    'side': {'knees_inward': 'Knee inward movement is hard to see from the side.',
             'lr_asymmetry': 'Only the near side is visible from the side.'},
}
# A COMPLETE repetition (ok/adjusted) gets form and fault labels, even when it is shallow:
# a full stand -> down -> up -> stand cycle that stays high is 'insufficient_depth', not a non-rep.
# incomplete_rep and not_a_rep get no form or fault labels.
BOUNDARY_LABELS = {
    'ok': 'Complete repetition (stand → down → up → stand), clip fits',
    'adjusted': 'Complete repetition, start/end adjusted by the annotator',
    'incomplete_rep': 'Incomplete / interrupted squat: started but no full cycle, or body left the frame (no labels)',
    'not_a_rep': 'Not a squat movement: walking, adjusting stance, set-up (no labels)',
}
NO_LABEL_BOUNDARIES = ('incomplete_rep', 'not_a_rep')
DETECTION_TYPES = {
    'counted': 'Counted by the rep counter',
    'shallow': 'Movement too shallow for the rep counter (candidate)',
    'cancelled': 'Movement not counted: tracking lost or too fast/slow (candidate)',
}
REVIEW_PASSES = ('primary', 'second')

ANNOTATOR_RE = re.compile(r'^[A-Za-z0-9_-]{1,32}$')
