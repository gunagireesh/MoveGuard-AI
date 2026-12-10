r"""Step 3: run MediaPipe Pose Landmarker on every organized squat video.

Uses the same model file as the web app (frontend/public/models/pose_landmarker_lite.task)
and the same settings (VIDEO mode, 1 person, confidences 0.5), so features match Phase 3.

Output:
  data/processed/landmarks/<video_id>.parquet   one row per frame:
      participant_id, video_id, view, label, frame, timestamp_ms, width, height, detected,
      lm00_x, lm00_y, lm00_z, lm00_vis, ... lm32_vis   (normalised x/y, MediaPipe z, visibility)
      Frames with no person keep detected = False and empty (NaN) landmark values.
  data/processed/landmark_extraction_log.csv     per-video counts and errors

  ml\\.venv\\Scripts\\python ml/scripts/03_extract_landmarks.py            (all videos, skips done ones)
  ml\\.venv\\Scripts\\python ml/scripts/03_extract_landmarks.py --limit 2  (quick test)
"""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import METADATA, PROCESSED, PROJECT_ROOT  # noqa: E402

MODEL = PROJECT_ROOT / 'frontend' / 'public' / 'models' / 'pose_landmarker_lite.task'
LM_COLS = [f'lm{i:02d}_{k}' for i in range(33) for k in ('x', 'y', 'z', 'vis')]


def make_landmarker(model: Path):
    vision = mp.tasks.vision
    opts = vision.PoseLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(model)),
        running_mode=vision.RunningMode.VIDEO,
        num_poses=1,
        min_pose_detection_confidence=0.5,
        min_pose_presence_confidence=0.5,
        min_tracking_confidence=0.5,
    )
    return vision.PoseLandmarker.create_from_options(opts)


def extract(video: dict, model: Path) -> tuple[pd.DataFrame, dict]:
    path = PROJECT_ROOT / video['organized_path']
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    rows = []
    t0 = time.time()
    with make_landmarker(model) as lm:  # a fresh landmarker per video: VIDEO mode needs rising timestamps
        frame_idx = 0
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            ts = int(round(frame_idx * 1000.0 / fps))
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            result = lm.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), ts)
            h, w = frame.shape[:2]
            row = [frame_idx, ts, w, h]
            if result.pose_landmarks:
                pts = result.pose_landmarks[0]
                row.append(True)
                for p in pts:
                    row += [p.x, p.y, p.z, p.visibility if p.visibility is not None else np.nan]
            else:
                row.append(False)
                row += [np.nan] * len(LM_COLS)
            rows.append(row)
            frame_idx += 1
    cap.release()
    df = pd.DataFrame(rows, columns=['frame', 'timestamp_ms', 'width', 'height', 'detected', *LM_COLS])
    for k in ('participant_id', 'video_id', 'view', 'label'):
        df.insert(0, k, video[k])
    df[LM_COLS] = df[LM_COLS].astype('float32')
    stats = {
        'video_id': video['video_id'],
        'frames': len(df),
        'frames_detected': int(df['detected'].sum()),
        'detected_share': round(float(df['detected'].mean()), 4) if len(df) else 0.0,
        'fps': round(fps, 3),
        'seconds_to_process': round(time.time() - t0, 1),
        'error': '' if len(df) else 'no frames decoded',
    }
    return df, stats


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0, help='process only the first N videos (testing)')
    ap.add_argument('--force', action='store_true', help='re-process videos that already have output')
    ap.add_argument('--model', default=str(MODEL))
    args = ap.parse_args()

    videos = pd.read_csv(METADATA / 'videos.csv')
    videos = videos[videos['readable']]
    if args.limit:
        videos = videos.head(args.limit)
    out_dir = PROCESSED / 'landmarks'
    out_dir.mkdir(parents=True, exist_ok=True)
    log_path = PROCESSED / 'landmark_extraction_log.csv'
    log = pd.read_csv(log_path) if log_path.exists() else pd.DataFrame()

    for n, v in enumerate(videos.to_dict('records'), 1):
        out = out_dir / f"{v['video_id']}.parquet"
        if out.exists() and not args.force:
            continue
        try:
            df, stats = extract(v, Path(args.model))
            if len(df):
                df.to_parquet(out, index=False)
        except Exception as e:  # report and continue
            stats = {'video_id': v['video_id'], 'frames': 0, 'frames_detected': 0, 'detected_share': 0.0, 'fps': None, 'seconds_to_process': None, 'error': repr(e)}
        stats['model'] = Path(args.model).name
        log = pd.concat([log[log.get('video_id', pd.Series(dtype=str)) != v['video_id']] if len(log) else log, pd.DataFrame([stats])], ignore_index=True)
        log.to_csv(log_path, index=False)
        print(f"[{n}/{len(videos)}] {v['video_id']}: {stats['frames_detected']}/{stats['frames']} frames with a person {stats['error']}", flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
