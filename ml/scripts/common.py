r"""Shared paths and helpers for the MoveGuard AI dataset pipeline (Phase 4)."""
from __future__ import annotations

import hashlib
import re
from pathlib import Path

ML_DIR = Path(__file__).resolve().parents[1]
PROJECT_ROOT = ML_DIR.parent
DATA = PROJECT_ROOT / 'data'
RAW = DATA / 'raw'
EXTRACTED = DATA / 'extracted' / 'squats'
METADATA = DATA / 'metadata'
ANNOTATIONS = DATA / 'annotations'
PROCESSED = DATA / 'processed'
REPORTS = DATA / 'reports'
SPLITS = PROCESSED / 'splits'
VIEWS = ('front', 'side', 'diagonal')

# Official source: "A Multi-View Raw Video Dataset of Seven Fitness Exercises with Good/Bad Form Labels",
# Mendeley Data, version 3, DOI 10.17632/kgbb3yn47p.3, licence CC BY 4.0.
DATASET = {
    'id': 'kgbb3yn47p',
    'version': 3,
    'doi': '10.17632/kgbb3yn47p.3',
    'licence': 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)',
    'page': 'https://data.mendeley.com/datasets/kgbb3yn47p/3',
    'archive_name': 'Dataset Exercise-wise.zip',
    'archive_url': 'https://data.mendeley.com/public-files/datasets/kgbb3yn47p/files/a31fa913-6f29-4c31-b1a6-414a718eebf4/file_downloaded',
    'archive_size': 3113452092,
    'archive_sha256_published': '6d927246dbd2ed8a314b41201c94ebdcbd1b4abec0851d1ca39f82afda8a5eed',
    'readme_url': 'https://data.mendeley.com/public-files/datasets/kgbb3yn47p/files/3f440066-de1c-4cf7-aed8-6d76c4ea178e/file_downloaded',
}

# subject_<ID>_<exercise>_<quality>_<view>.mp4 (official naming convention)
NAME_RE = re.compile(r'^subject_(?P<subject>\d+)_(?P<exercise>[a-z_]+?)_(?P<label>good|bad)_(?P<view>front|side|diagonal)\.mp4$', re.I)


def parse_name(filename: str) -> dict | None:
    m = NAME_RE.match(Path(filename).name)
    if not m:
        return None
    d = m.groupdict()
    return {
        'participant_id': f"subject_{d['subject']}",
        'exercise': d['exercise'].lower(),
        'label': d['label'].lower(),
        'view': d['view'].lower(),
        'video_id': Path(filename).stem,
    }


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def ensure_dirs() -> None:
    for d in [RAW, *(EXTRACTED / v for v in VIEWS), METADATA, ANNOTATIONS, PROCESSED, REPORTS]:
        d.mkdir(parents=True, exist_ok=True)
