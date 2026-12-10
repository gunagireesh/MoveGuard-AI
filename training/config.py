r"""Phase 5 training configuration: paths, seed, feature schema and decision rules.

Everything a reviewer may want to check or change lives here, so a training run is
fully described by this file plus the Phase 4 processed data.

  ml\.venv\Scripts\python -m training.train        (run from the project root)
"""
from __future__ import annotations

from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATA = PROJECT_ROOT / 'data'
METADATA = DATA / 'metadata'
PROCESSED = DATA / 'processed'
SPLITS = PROCESSED / 'splits'
ANNOTATIONS = DATA / 'annotations'

MODELS = PROJECT_ROOT / 'models'
CHECKPOINTS = MODELS / 'checkpoints'
PRODUCTION = MODELS / 'production'
REPORTS = PROJECT_ROOT / 'reports'
EVAL_DIR = REPORTS / 'ml_evaluation'
PLOTS_DIR = REPORTS / 'plots'
# The browser app imports the exported model from here (copied by export_model.py).
FRONTEND_MODEL = PROJECT_ROOT / 'frontend' / 'src' / 'features' / 'squat' / 'model' / 'squatFormModel.json'

SEED = 20261210
MODEL_NAME = 'moveguard-squat-form'
MODEL_VERSION = '0.1.0'

# ---------------------------------------------------------------------------
# What the model predicts
# ---------------------------------------------------------------------------
# The public dataset labels whole videos ("good" or "bad" squat form), not single
# repetitions, and no repetition has been reviewed by a person (Phase 4 annotation
# template is empty). So the model is trained at the level the labels exist:
# one SESSION (a recording of several reps from one camera view) -> good / bad form.
# It is NOT a per-repetition classifier.
TARGET_LEVEL = 'session'
POSITIVE_CLASS = 'bad'          # "positive" = the model flags the session's form as bad
CLASSES = ('good', 'bad')
SUPPORTED_VIEWS = ('front', 'side')  # diagonal is not analysed by the app

# A session needs at least this many counted reps to get a prediction (app and training).
MIN_REPS = 3
# ...and the camera must have tracked the full body in at least this share of rep frames.
MIN_USABLE_SHARE = 0.8

# ---------------------------------------------------------------------------
# Feature schema (ORDER MATTERS: the TypeScript port uses exactly this order)
# ---------------------------------------------------------------------------
# Each feature is an aggregate over the session's counted reps. Per-rep inputs come
# from data/processed/reps.csv (same maths as the live app).
#   view-gated features are only defined for one view; for the other view they are
#   missing and the imputer fills them with the training mean (standardised to 0).
FEATURES: list[dict] = [
    {'name': 'view_side', 'views': 'all', 'desc': '1 for side view, 0 for front view'},
    {'name': 'peak_depth_median', 'views': 'all', 'desc': 'median hip descent ratio at the deepest point'},
    {'name': 'rep_duration_s_median', 'views': 'all', 'desc': 'median rep duration (s)'},
    {'name': 'descent_s_median', 'views': 'all', 'desc': 'median time from rep start to deepest point (s)'},
    {'name': 'ascent_s_median', 'views': 'all', 'desc': 'median time from deepest point to standing (s)'},
    {'name': 'visibility_mean', 'views': 'all', 'desc': 'mean MediaPipe visibility of the key landmarks during reps'},
    {'name': 'front_knee_angle_median', 'views': 'front', 'desc': 'median of the mean of left/right smallest front-plane knee angles (deg)'},
    {'name': 'front_knee_angle_lr_diff_median', 'views': 'front', 'desc': 'median left/right difference of smallest front-plane knee angles (deg)'},
    {'name': 'front_knee_inward_max_median', 'views': 'front', 'desc': 'median of the larger left/right knee-inward movement vs standing (hip widths; knee-to-ankle proxy)'},
    {'name': 'front_knee_inward_lr_diff_median', 'views': 'front', 'desc': 'median left/right difference in knee-inward movement (hip widths)'},
    {'name': 'front_hip_tilt_abs_median', 'views': 'front', 'desc': 'median absolute hip tilt change vs standing (share of leg length)'},
    {'name': 'side_knee_angle_median', 'views': 'side', 'desc': 'median smallest knee flexion angle, near side (deg)'},
    {'name': 'side_hip_angle_median', 'views': 'side', 'desc': 'median smallest hip angle, near side (deg)'},
    {'name': 'side_trunk_lean_median', 'views': 'side', 'desc': 'median largest trunk lean from vertical (deg)'},
    {'name': 'side_hip_below_knee_median', 'views': 'side', 'desc': 'median of (hip y - knee y) / leg length at the deepest point (>= 0: hip at or below knee)'},
    {'name': 'side_heel_lift_median', 'views': 'side', 'desc': 'median heel rise vs standing (leg lengths); missing when heels were not reliably visible'},
]
FEATURE_NAMES = [f['name'] for f in FEATURES]
# Never used as model inputs (identifiers / labels / bookkeeping).
IDENTIFIER_COLUMNS = ['participant_id', 'video_id', 'rep_id', 'split', 'label', 'video_label', 'sha256']

# ---------------------------------------------------------------------------
# Model comparison and selection rules (fixed BEFORE looking at results)
# ---------------------------------------------------------------------------
CV_FOLDS = 5  # participant-grouped folds over train+val
# Selection: highest mean grouped-CV macro-F1. A more complex model (forest/boosting)
# must beat logistic regression by at least this margin to be chosen, because LR can
# be ported exactly to the browser and its outputs can be explained per feature.
COMPLEXITY_MARGIN = 0.05
# The app shows "uncertain" instead of a verdict when P(bad) falls in this band.
UNCERTAIN_BAND = (0.35, 0.65)
# ...or when any standardised feature lies further than this from the training mean.
OUT_OF_RANGE_Z = 4.0

# Rule baseline: the app's own Phase 3 observation thresholds (no fitting).
# A session is called "bad" when at least this share of its reps has an observation.
RULE_SESSION_SHARE = 0.5

# Deployment policy from the grouped-CV evidence on train+val (NOT from the test split):
# a logistic regression on side-view sessions alone scored about chance (macro-F1 ~0.5),
# front-view alone about 0.78. So the app shows a model verdict only for these views and
# reports side-view sessions as "model not reliable for this view". See MODEL_LIMITATIONS.md.
RELIABLE_VIEWS = ('front',)

# Owner's review of Phase 5 (2026-12-10): NOT approved as the final classifier. Kept as an
# experimental session-level baseline for comparison with a future rep-level model.
MODEL_STATUS = 'experimental-baseline'
MODEL_STATUS_NOTE = ('Session-level baseline trained on video-level labels only (test accuracy 0.62 on 13 sessions). '
                     'Not approved as MoveGuard AI\'s final movement classifier. Kept for comparison.')
