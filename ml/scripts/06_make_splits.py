r"""Step 6: participant-wise train / validation / test splits.

Every participant goes to exactly one split, so no frames or reps from the same
person appear in two splits. The assignment is random with a fixed seed (repeatable)
and 70 / 15 / 15 by participant count.

Outputs (data/processed/splits/):
  participants.csv            participant_id -> split
  train_videos.csv, val_videos.csv, test_videos.csv
  train_reps.csv,   val_reps.csv,   test_reps.csv    (when reps exist)
  split_report.md             counts per split and the overlap check

  ml\\.venv\\Scripts\\python ml/scripts/06_make_splits.py
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import METADATA, PROCESSED, REPORTS, SPLITS  # noqa: E402

SEED = 20261209
SHARES = {'train': 0.70, 'val': 0.15, 'test': 0.15}


def main() -> int:
    SPLITS.mkdir(parents=True, exist_ok=True)
    videos = pd.read_csv(METADATA / 'videos.csv')
    quality = pd.read_csv(REPORTS / 'video_quality.csv') if (REPORTS / 'video_quality.csv').exists() else None
    if quality is not None:
        videos = videos.merge(quality[['video_id', 'usable_for_training', 'problems']], on='video_id', how='left')
    reps_path = PROCESSED / 'reps.parquet'
    reps = pd.read_parquet(reps_path) if reps_path.exists() else pd.DataFrame()

    participants = sorted(videos.participant_id.unique())
    rng = np.random.default_rng(SEED)
    order = list(rng.permutation(participants))
    n = len(order)
    n_test = max(1, round(n * SHARES['test']))
    n_val = max(1, round(n * SHARES['val']))
    assign = {p: 'test' for p in order[:n_test]}
    assign |= {p: 'val' for p in order[n_test:n_test + n_val]}
    assign |= {p: 'train' for p in order[n_test + n_val:]}
    pd.DataFrame(sorted(assign.items()), columns=['participant_id', 'split']).to_csv(SPLITS / 'participants.csv', index=False)

    videos['split'] = videos.participant_id.map(assign)
    lines = ['# Participant-wise splits', '', f'Seed {SEED}; shares {SHARES} by participant.', '']
    for s in SHARES:
        v = videos[videos.split == s]
        v.to_csv(SPLITS / f'{s}_videos.csv', index=False)
        lines.append(f'- **{s}**: {v.participant_id.nunique()} participants ({", ".join(sorted(v.participant_id.unique()))}), '
                     f'{len(v)} videos (good {int((v.label == "good").sum())}, bad {int((v.label == "bad").sum())})'
                     + (f', usable front/side videos {int(v.usable_for_training.fillna(False).sum())}' if 'usable_for_training' in v else ''))
        if len(reps):
            r = reps[reps.participant_id.map(assign) == s]
            r.to_csv(SPLITS / f'{s}_reps.csv', index=False)
            lines[-1] += f', counted reps {len(r)} (good {int((r.video_label == "good").sum())}, bad {int((r.video_label == "bad").sum())})'
    sets = {s: set(videos[videos.split == s].participant_id) for s in SHARES}
    overlap = (sets['train'] & sets['val']) | (sets['train'] & sets['test']) | (sets['val'] & sets['test'])
    lines += ['', f'Participant overlap between splits: {"NONE (check passed)" if not overlap else sorted(overlap)}', '']
    (SPLITS / 'split_report.md').write_text('\n'.join(lines), encoding='utf-8')
    print('\n'.join(lines))
    return 0 if not overlap else 1


if __name__ == '__main__':
    sys.exit(main())
