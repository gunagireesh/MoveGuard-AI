r"""Step 5: data quality checks and dataset statistics.

Outputs:
  data/reports/video_quality.csv        one row per video with every check below
  data/reports/landmark_missing.csv     per video, share of frames each key landmark was not visible
  data/reports/dataset_summary.md       counts by label, view and participant
  data/reports/data_quality_report.md   missing landmarks, unusable videos, rep detection, caveats

  ml\\.venv\\Scripts\\python ml/scripts/05_quality_report.py
"""
from __future__ import annotations

import datetime as dt
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import METADATA, PROCESSED, RAW, REPORTS  # noqa: E402
from squat_features import KEY_LANDMARKS, VISIBILITY_THRESHOLD  # noqa: E402

NAMES = {0: 'nose', 11: 'left_shoulder', 12: 'right_shoulder', 23: 'left_hip', 24: 'right_hip', 25: 'left_knee', 26: 'right_knee',
         27: 'left_ankle', 28: 'right_ankle', 29: 'left_heel', 30: 'right_heel', 31: 'left_toe', 32: 'right_toe'}
# A video is usable for training when it decodes, a person is found in most frames,
# the view's full-body check passes often enough, and at least one rep was counted.
MIN_DETECTED = 0.8
MIN_USABLE = 0.5


def md_table(df: pd.DataFrame) -> str:
    cols = [str(c) for c in df.columns]
    lines = ['| ' + ' | '.join(cols) + ' |', '|' + '---|' * len(cols)]
    lines += ['| ' + ' | '.join(str(x) for x in row) + ' |' for row in df.itertuples(index=False)]
    return '\n'.join(lines)


def main() -> int:
    REPORTS.mkdir(parents=True, exist_ok=True)
    videos = pd.read_csv(METADATA / 'videos.csv')
    log = pd.read_csv(PROCESSED / 'landmark_extraction_log.csv') if (PROCESSED / 'landmark_extraction_log.csv').exists() else pd.DataFrame(columns=['video_id'])
    ff = pd.read_parquet(PROCESSED / 'frame_features.parquet') if (PROCESSED / 'frame_features.parquet').exists() else pd.DataFrame()
    reps = pd.read_parquet(PROCESSED / 'reps.parquet') if (PROCESSED / 'reps.parquet').exists() else pd.DataFrame()
    events = pd.read_csv(PROCESSED / 'rep_events.csv') if (PROCESSED / 'rep_events.csv').stat().st_size > 2 else pd.DataFrame(columns=['video_id', 'type'])

    missing_rows = []
    lm_dir = PROCESSED / 'landmarks'
    for vid in videos.video_id:
        p = lm_dir / f'{vid}.parquet'
        if not p.exists():
            continue
        df = pd.read_parquet(p)
        row = {'video_id': vid}
        for i in KEY_LANDMARKS:
            vis = df[f'lm{i:02d}_vis'].fillna(0)
            row[NAMES[i]] = round(float((vis < VISIBILITY_THRESHOLD).mean()), 3)
        missing_rows.append(row)
    missing = pd.DataFrame(missing_rows)
    missing.to_csv(REPORTS / 'landmark_missing.csv', index=False)

    q = videos[['video_id', 'participant_id', 'label', 'view', 'readable', 'fps', 'frame_count', 'width', 'height', 'duration_s', 'size_bytes']].copy()
    q = q.merge(log[['video_id', 'frames', 'frames_detected', 'detected_share', 'error']] if len(log) else log, on='video_id', how='left')
    if len(ff):
        agg = ff.groupby('video_id').agg(usable_share=('usable', 'mean'), wrong_view_share=('wrong_view', 'mean'), key_visibility_mean=('key_visibility_mean', 'mean'))
        q = q.merge(agg.reset_index(), on='video_id', how='left')
    q['reps_counted'] = q.video_id.map(reps.groupby('video_id').size() if len(reps) else {}).fillna(0).astype(int)
    q['shallow_movements'] = q.video_id.map(events[events.type == 'shallow'].groupby('video_id').size() if len(events) else {}).fillna(0).astype(int)
    q['cancelled_movements'] = q.video_id.map(events[events.type == 'cancelled'].groupby('video_id').size() if len(events) else {}).fillna(0).astype(int)

    def problems(r) -> str:
        p = []
        if not r.readable:
            p.append('video cannot be decoded')
        if pd.isna(r.get('frames')) or r.get('frames', 0) == 0:
            p.append('no landmarks extracted')
        else:
            if r.detected_share < MIN_DETECTED:
                p.append(f'person found in only {r.detected_share:.0%} of frames')
            if r.get('usable_share', 0) < MIN_USABLE:
                p.append(f'full-body check passed in only {r.get("usable_share", 0):.0%} of frames')
            if r.get('wrong_view_share', 0) > 0.2:
                p.append(f'body orientation does not match the "{r.view}" view in {r.wrong_view_share:.0%} of frames')
            if r.reps_counted == 0:
                p.append('no squat rep counted')
        if isinstance(r.get('error'), str) and r.error:
            p.append(f'extraction error: {r.error}')
        return '; '.join(p)

    q['problems'] = q.apply(problems, axis=1)
    q['usable_for_training'] = q['problems'] == ''
    q.loc[q.view == 'diagonal', 'usable_for_training'] = False  # the app has no diagonal analysis
    q.loc[q.view == 'diagonal', 'problems'] = q.loc[q.view == 'diagonal', 'problems'].where(q.view != 'diagonal', '') .str.cat(['diagonal view: not analysed by the app (kept for reference)'] * int((q.view == 'diagonal').sum()), sep='; ').str.strip('; ')
    q.to_csv(REPORTS / 'video_quality.csv', index=False)

    dl = json.loads((RAW / 'download_log.json').read_text(encoding='utf-8')) if (RAW / 'download_log.json').exists() else {}
    participants = sorted(videos.participant_id.unique())
    all_ids = [f'subject_{i:03d}' for i in range(1, 27)]
    absent = [p for p in all_ids if p not in participants]
    pv = videos.pivot_table(index='participant_id', columns=['label', 'view'], values='video_id', aggfunc='count', fill_value=0)
    pv.columns = [f'{a}_{b}' for a, b in pv.columns]
    expected_cols = [f'{l}_{v}' for l in ('good', 'bad') for v in ('front', 'side', 'diagonal')]
    pv = pv.reindex(columns=expected_cols, fill_value=0)
    incomplete = pv[(pv < 1).any(axis=1)]

    now = dt.datetime.now().strftime('%Y-%m-%d %H:%M')
    by_lv = videos.pivot_table(index='view', columns='label', values='video_id', aggfunc='count', fill_value=0).reset_index()
    summary = [
        '# Dataset summary (bodyweight squat subset)', '', f'Generated {now} by ml/scripts/05_quality_report.py from the actual files.', '',
        'Source: A Multi-View Raw Video Dataset of Seven Fitness Exercises with Good/Bad Form Labels, Mendeley Data V3, doi:10.17632/kgbb3yn47p.3, CC BY 4.0.', '',
        f'- Squat videos: **{len(videos)}** ({videos.size_bytes.sum() / 1e6:.1f} MB), from **{len(participants)}** participants.',
        f'- Participant IDs in the squat subset: {participants[0]} to {participants[-1]}' + (f'; missing: {", ".join(absent)}' if absent else '') + '.',
        f'- Full archive: {dl.get("archive_entries", "?")} entries; only the squat folder was extracted.',
        f'- Total video duration: {videos.duration_s.sum() / 60:.1f} minutes; frame rates seen: {sorted(set(videos.fps.dropna().round(1)))}.',
        f'- Resolutions seen: {sorted(set(zip(videos.width.dropna().astype(int), videos.height.dropna().astype(int))))}.', '',
        '## Videos by view and label (video-level labels from the dataset)', '', md_table(by_lv), '',
        '## Participants missing a label/view combination', '',
        md_table(incomplete.reset_index()) if len(incomplete) else 'Every participant has all six label/view combinations.', '',
        '## Counted reps (Phase 3 rep counter, ported to Python)', '',
    ]
    if len(reps):
        rv = reps.pivot_table(index='view', columns='video_label', values='rep_id', aggfunc='count', fill_value=0).reset_index()
        summary += [md_table(rv), '', f'Total counted reps: **{len(reps)}**. Rep labels are inherited from the video and are **not verified** (rep_label_verified = False).', '']
    (REPORTS / 'dataset_summary.md').write_text('\n'.join(summary), encoding='utf-8')

    unusable = q[~q.usable_for_training & (q.view != 'diagonal')]
    report = [
        '# Data quality report', '', f'Generated {now} by ml/scripts/05_quality_report.py.', '',
        f'- Videos checked: {len(q)}. Decodable: {int(q.readable.sum())}. Landmarks extracted: {int(q.frames.notna().sum())}.',
        f'- Frames processed: {int(q.frames.sum()) if q.frames.notna().any() else 0:,}; frames with a person: {int(q.frames_detected.sum()) if q.frames_detected.notna().any() else 0:,}.',
        f'- Front and side videos usable for training: {int(q[q.view != "diagonal"].usable_for_training.sum())} of {int((q.view != "diagonal").sum())}.',
        f'- Diagonal videos ({int((q.view == "diagonal").sum())}) are kept with landmarks but marked not usable, because the app only analyses front and side views.', '',
        f'Usable means: decodes, a person found in at least {MIN_DETECTED:.0%} of frames, the view\'s full-body check passes in at least {MIN_USABLE:.0%} of frames, and at least one rep was counted.', '',
        '## Front/side videos not usable, and why', '',
        md_table(unusable[['video_id', 'detected_share', 'usable_share', 'reps_counted', 'problems']].round(3)) if len(unusable) else 'None.', '',
        '## Most often missing key landmarks (share of frames with visibility < 0.5, mean over videos)', '',
    ]
    if len(missing):
        mm = missing.merge(videos[['video_id', 'view']], on='video_id')
        report += [md_table(mm.groupby('view')[list(NAMES.values())].mean().round(3).reset_index()), '',
                   'In side view the far-side points are expected to be hidden; only the near side is used.', '']
    report += [
        '## Label caveats', '',
        '- Good/Bad labels are per video, from the dataset filenames. The dataset does not say which reps are faulty or which fault was shown.',
        '- No rep-level fault labels were created. Use data/annotations/ to review reps by hand.', '',
        '## Distribution checks', '',
        f'- Labels: {videos.label.value_counts().to_dict()}.', f'- Views: {videos.view.value_counts().to_dict()}.',
        f'- Videos per participant: min {videos.groupby("participant_id").size().min()}, max {videos.groupby("participant_id").size().max()}.', '',
    ]
    if len(reps):
        report += [f'- Counted reps per participant: min {reps.groupby("participant_id").size().min()}, max {reps.groupby("participant_id").size().max()}.',
                   f'- Counted reps by label: {reps.video_label.value_counts().to_dict()}.', '']
    (REPORTS / 'data_quality_report.md').write_text('\n'.join(report), encoding='utf-8')
    print((REPORTS / 'dataset_summary.md').read_text(encoding='utf-8'))
    print('\n'.join(report[:8]))
    return 0


if __name__ == '__main__':
    sys.exit(main())
