r"""Step 2: organize the squat videos by camera view and build the video metadata table.

Copies (never moves) each original video from data/raw/ to
  data/extracted/squats/<front|side|diagonal>/<original filename>
and probes every video with OpenCV (readable? fps, frames, size, duration).

Outputs:
  data/metadata/videos.csv        one row per video: ids, label, view, paths, sha256, probe results
  data/metadata/dataset_info.json source, version, licence and citation

  ml\\.venv\\Scripts\\python ml/scripts/02_organize_dataset.py
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import cv2
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DATASET, EXTRACTED, METADATA, PROJECT_ROOT, RAW, ensure_dirs, parse_name, sha256_file  # noqa: E402


def probe(path: Path) -> dict:
    cap = cv2.VideoCapture(str(path))
    info = {'readable': False, 'fps': None, 'frame_count': None, 'width': None, 'height': None, 'duration_s': None, 'probe_error': ''}
    try:
        if not cap.isOpened():
            info['probe_error'] = 'cannot open'
            return info
        fps = cap.get(cv2.CAP_PROP_FPS) or 0
        n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        ok, frame = cap.read()
        if not ok or frame is None:
            info['probe_error'] = 'no decodable frame'
            return info
        h, w = frame.shape[:2]  # after OpenCV applies the rotation tag
        info.update(readable=True, fps=round(fps, 3) if fps else None, frame_count=n, width=w, height=h,
                    duration_s=round(n / fps, 3) if fps and n else None)
        return info
    finally:
        cap.release()


def main() -> int:
    ensure_dirs()
    videos = sorted((RAW / 'Dataset Exercise-wise' / 'squat').rglob('*.mp4'))
    if not videos:
        print('No squat videos in data/raw. Run 01_download_squats.py first.')
        return 1
    rows = []
    for v in videos:
        meta = parse_name(v.name)
        if meta is None:
            print(f'WARNING: name does not follow the dataset convention, skipped: {v.name}')
            continue
        folder_label, folder_view = v.parent.parent.name, v.parent.name
        dest = EXTRACTED / meta['view'] / v.name
        if not dest.exists() or dest.stat().st_size != v.stat().st_size:
            shutil.copy2(v, dest)
        digest = sha256_file(v)
        if sha256_file(dest) != digest:
            print(f'ERROR: copy differs from original: {v.name}')
            return 1
        rows.append({
            **meta,
            'label_source': 'dataset filename/folder (video-level)',
            'folder_label_matches_name': folder_label == meta['label'],
            'folder_view_matches_name': folder_view == meta['view'],
            'raw_path': v.relative_to(PROJECT_ROOT).as_posix(),
            'organized_path': dest.relative_to(PROJECT_ROOT).as_posix(),
            'size_bytes': v.stat().st_size,
            'sha256': digest,
            **probe(v),
        })
    df = pd.DataFrame(rows).sort_values(['participant_id', 'label', 'view'])
    df.to_csv(METADATA / 'videos.csv', index=False)
    (METADATA / 'dataset_info.json').write_text(json.dumps({
        **DATASET,
        'citation': 'A Multi-View Raw Video Dataset of Seven Fitness Exercises with Good/Bad Form Labels. Mendeley Data, V3. doi:10.17632/kgbb3yn47p.3',
        'changes_made': 'Only bodyweight squat videos were taken; videos are unmodified copies. Landmarks and features are derived data.',
    }, indent=2), encoding='utf-8')
    print(f'{len(df)} videos organized; {int((~df.readable).sum())} unreadable.')
    print(df.groupby(['view', 'label']).size().unstack(fill_value=0))
    return 0


if __name__ == '__main__':
    sys.exit(main())
