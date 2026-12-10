r"""Clean, separate calibration workspaces for each annotator, plus an adjudicator-only folder.

  ml\.venv\Scripts\python -m annotation.calibration_workspaces create  --annotators A1,A2
  ml\.venv\Scripts\python -m annotation.calibration_workspaces verify
  ml\.venv\Scripts\python -m annotation.calibration_workspaces collect     (after both have finished)

The workspaces are created OUTSIDE this git repository (default: ..\moveguard-calibration\), so
they contain no .git folder and no history. Each one holds only what labelling needs:
  annotation/   the tool (server, storage, validation, page); no batch-selection, key, report,
                practice-clip or training code
  data/clips.csv  the 36 movements under neutral names (cal_01..cal_36, video_01..):
                original video IDs contain the dataset's good/bad label, so they are replaced;
                participant ID, view, movement number and timestamps are kept; no dataset label,
                no measurements
  data/videos/  copies of the needed videos, renamed to the neutral names
  labels/       empty; this annotator's labels only
  REP_ANNOTATION_GUIDE.md, README.md, start_annotation.ps1 (fixed annotator ID and port)
The adjudicator folder (default ..\moveguard-adjudicator-only\, a separate tree that no
workspace contains or links to) holds the alias map (neutral name -> original rep and video IDs) and the
calibration key, written without being displayed. 'collect' copies each annotator's finished
labels back into data/annotations/calibration/labels/ under the ORIGINAL IDs (never
overwriting), so the agreement report and the main project keep the original references.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from .calibration_batch import CAL_DIR, CAL_QUEUE, build
from .config import ANNOTATIONS, PROJECT_ROOT, SEED
from .store import check_annotator, read_file, validate, write_file

ROOT = PROJECT_ROOT.parent / 'moveguard-calibration'
ADJ_ROOT = PROJECT_ROOT.parent / 'moveguard-adjudicator-only'
CLIPS = 'data/clips.csv'
TOOL_FILES = ['__init__.py', 'config.py', 'store.py', 'export.py', 'server.py',
              'static/index.html', 'static/app.js', 'static/style.css']
# strings that must never appear in an annotator workspace (key, selection, dataset label, other tooling)
FORBIDDEN_TEXT = ['calibration_key', 'selection_reason', 'dataset_video_label', '_squat_good_', '_squat_bad_',
                  'calibration_batch', 'calibration_report', 'calibration_examples', 'calibration_workspaces',
                  'knee_inward_max', 'max_hip_below_knee', 'reps.csv']
FORBIDDEN_NAMES = ['.git', 'calibration_key.csv', 'calibration_examples.csv', 'rep_queue.csv', 'reps.csv', 'tests',
                   'calibration_queue.csv', 'tool_label.png', 'alias_map.csv', 'workspaces.json', 'Thumbs.db', 'desktop.ini']
VIDEO_EXTS = {'.mp4'}
# MP4 atoms that could carry a title, description, comment or a thumbnail image
MP4_META_ATOMS = [b'\xa9nam', b'\xa9cmt', b'\xa9des', b'desc', b'titl', b'covr', b'\xa9ART', b'keyw', b'ldes']
TOP_FILES = {'README.md', 'REP_ANNOTATION_GUIDE.md', 'start_annotation.ps1', 'requirements.txt'}


CONTAINERS = {b'moov', b'udta', b'meta', b'ilst', b'trak', b'mdia', b'minf', b'stbl', b'edts', b'dinf'}


def mp4_atoms(data: bytes, start: int = 0, end: int | None = None, path: tuple = ()) -> list[tuple]:
    """Walks the MP4 box tree (structure only, not the compressed media) and returns every box path."""
    end = len(data) if end is None else end
    out, i = [], start
    while i + 8 <= end:
        size = int.from_bytes(data[i:i + 4], 'big')
        kind = data[i + 4:i + 8]
        hdr = 8
        if size == 1:
            size, hdr = int.from_bytes(data[i + 8:i + 16], 'big'), 16
        elif size == 0:
            size = end - i
        if size < hdr or i + size > end:
            break
        out.append(path + (kind,))
        if kind in CONTAINERS:
            body = i + hdr + (4 if kind == b'meta' else 0)        # 'meta' has a version/flags field
            out += mp4_atoms(data, body, i + size, path + (kind,))
        i += size
    return out


def mp4_metadata(data: bytes) -> list[str]:
    """User-visible metadata boxes: anything under udta other than the encoder tag, and any cover image."""
    found = []
    for p in mp4_atoms(data):
        if b'udta' in p and len(p) > p.index(b'udta') + 1:
            leaf = p[-1]
            if leaf not in (b'meta', b'hdlr', b'ilst', bytes([0xA9]) + b'too', b'data'):   # 0xA9 'too' = encoder tag
                found.append('/'.join(x.decode('latin-1') for x in p))
    return found


def allowed_file(rel: Path, ann: str) -> bool:
    """Allowlist: only these files may exist in a workspace (plus Python's own bytecode cache)."""
    r = rel.as_posix()
    return (r in TOP_FILES or r == CLIPS or r == f'labels/{ann}.json'
            or r in {f'annotation/{f}' for f in TOOL_FILES}
            or re.fullmatch(r'data/videos/video_\d\d\.mp4', r) is not None
            or re.fullmatch(r'annotation/__pycache__/[a-z_]+\.cpython-\d+\.pyc', r) is not None)


def h(s: str) -> str:
    return hashlib.sha256(f'{SEED}:workspace:{s}'.encode()).hexdigest()


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def alias_map(q: pd.DataFrame) -> pd.DataFrame:
    vids = sorted(q.video_id.unique(), key=h)               # neutral, label-free order
    vmap = {v: f'video_{i + 1:02d}' for i, v in enumerate(vids)}
    q = q.assign(video_alias=q.video_id.map(vmap)).sort_values(['video_alias', 'rep_number'])
    q['rep_alias'] = [f'cal_{i + 1:02d}' for i in range(len(q))]
    return q[['rep_alias', 'rep_uid', 'video_alias', 'video_id', 'participant_id', 'view', 'rep_number', 'start_ms', 'end_ms']]


def workspace_queue(q: pd.DataFrame, amap: pd.DataFrame) -> pd.DataFrame:
    m = amap.set_index('rep_uid')
    w = q.copy()
    w['video_path'] = 'data/videos/' + w.rep_uid.map(m.video_alias) + '.mp4'
    w['video_id'] = w.rep_uid.map(m.video_alias)
    w['rep_uid'] = w.rep_uid.map(m.rep_alias)
    w['peak_depth'] = float('nan')        # no measurements in the workspace
    w['counter_rep_index'] = pd.NA
    w['detection_note'] = ''
    w['split'] = 'calibration'            # the real split is not needed for labelling
    return w.sort_values('rep_uid').reset_index(drop=True)


def guide_for_workspace() -> str:
    g = (ANNOTATIONS / 'REP_ANNOTATION_GUIDE.md').read_text(encoding='utf-8')
    a, b = g.index('## Calibration (before the main pass)'), g.index('## Second review and disagreements')
    calib = ('## Calibration\n\nYou are labelling the calibration batch on your own. Start the tool with `start_annotation.ps1` '
             '(see README.md). Your ID is fixed, you see only your own labels, and each label is locked once saved, so check '
             'it before pressing Save. Do not talk about the clips with the other annotator until you have both finished.\n\n')
    return g[:a] + calib + g[b:]


def readme(ann: str, port: int) -> str:
    return f'''# MoveGuard AI calibration workspace: {ann}

This folder is only for annotator **{ann}**. It holds the annotation tool, the 36 calibration
movements (under neutral names) and your labels. It holds nothing else from the project.

1. Read `REP_ANNOTATION_GUIDE.md`.
2. Right-click `start_annotation.ps1` -> *Run with PowerShell* (or run `powershell -ExecutionPolicy Bypass -File start_annotation.ps1`).
3. Open http://127.0.0.1:{port} in a browser. Your ID ({ann}) is already filled in.
4. Label all 36 movements. Choose the movement status first; form quality and faults are only
   for complete repetitions. "Uncertain" is always allowed. Labels lock once saved.
5. When all 36 are done, close the PowerShell window and tell the project lead.

Your labels are saved in `labels/{ann}.json`. Do not edit, copy or share that file, and do not
open anyone else's workspace.
'''


def ps1(ann: str, port: int, python: Path) -> str:
    return (f'# Starts the blind calibration tool for {ann} on http://127.0.0.1:{port}\n'
            '$ErrorActionPreference = "Stop"\nSet-Location -LiteralPath $PSScriptRoot\n'
            f'$py = "{python}"\nif (-not (Test-Path -LiteralPath $py)) {{ $py = "python" }}\n'
            f'& $py -m annotation.server --queue {CLIPS} --labels-dir labels '
            f'--calibration-annotator {ann} --port {port}\n')


def create(annotators: list[str], root: Path, force: bool, adj: Path = ADJ_ROOT) -> int:
    q = pd.read_csv(CAL_QUEUE, dtype={'counter_rep_index': 'Int64'})
    if 'dataset_video_label' in q.columns:
        raise SystemExit('calibration queue still holds the dataset label; rebuild it first')
    amap = alias_map(q)
    wq = workspace_queue(q, amap)
    python = PROJECT_ROOT / 'ml' / '.venv' / 'Scripts' / 'python.exe'
    for i, ann in enumerate(annotators):
        ws = root / f'annotator_{i + 1}'
        if ws.exists():
            if any((ws / 'labels').glob('*.json')) and not force:
                raise SystemExit(f'{ws} already has labels; refusing to rebuild it')
            if not force:
                raise SystemExit(f'{ws} exists; use --force to rebuild an EMPTY workspace')
            shutil.rmtree(ws)
        (ws / 'annotation' / 'static').mkdir(parents=True)
        for f in TOOL_FILES:
            shutil.copy2(PROJECT_ROOT / 'annotation' / f, ws / 'annotation' / f)
        (ws / 'data' / 'videos').mkdir(parents=True)
        (ws / 'labels').mkdir()
        wq.to_csv(ws / CLIPS, index=False)
        for vid, alias in amap[['video_id', 'video_alias']].drop_duplicates().itertuples(index=False):
            src = PROJECT_ROOT / q.loc[q.video_id == vid, 'video_path'].iat[0]
            shutil.copyfile(src, ws / 'data' / 'videos' / f'{alias}.mp4')   # copyfile: no metadata/timestamps
        port = 8766 + i
        (ws / 'REP_ANNOTATION_GUIDE.md').write_text(guide_for_workspace(), encoding='utf-8')
        (ws / 'README.md').write_text(readme(ann, port), encoding='utf-8')
        (ws / 'start_annotation.ps1').write_text(ps1(ann, port, python), encoding='utf-8')
        (ws / 'requirements.txt').write_text('pandas\n', encoding='utf-8')
    adj.mkdir(parents=True, exist_ok=True)
    amap.to_csv(adj / 'alias_map.csv', index=False)
    _, key = build()
    key.to_csv(adj / 'calibration_key.csv', index=False)       # written, never printed
    meta = {'created_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'annotators': annotators,
            'workspaces': {a: str((root / f'annotator_{i + 1}').resolve()) for i, a in enumerate(annotators)},
            'calibration_queue_sha256': sha(CAL_QUEUE), 'key_sha256': sha(adj / 'calibration_key.csv'),
            'key_rows': int(len(key))}
    (adj / 'workspaces.json').write_text(json.dumps(meta, indent=1), encoding='utf-8')
    (adj / 'README.md').write_text(
        '# Adjudicator only\n\nDo not give this folder to annotators. `alias_map.csv` links the neutral names in the '
        'workspaces to the original rep and video IDs (the video IDs contain the dataset good/bad label). '
        '`calibration_key.csv` says why each movement was picked; open it only after both annotators have finished '
        'and the agreement report has been produced.\n', encoding='utf-8')
    print(f'created {len(annotators)} workspaces in {root}; adjudicator files in {adj}; key rows: {len(key)} (not displayed)')
    return verify(adj)


def workspaces(adj: Path) -> dict[str, Path]:
    meta = json.loads((adj / 'workspaces.json').read_text(encoding='utf-8'))
    return {a: Path(d) for a, d in meta['workspaces'].items()}


def verify(adj: Path = ADJ_ROOT) -> int:
    """Checks each workspace for anything it must not hold. Prints findings; returns 1 if any."""
    problems = []
    ws = workspaces(adj)
    adj_r = adj.resolve()
    for ann, d in ws.items():
        others = [a for a in ws if a != ann]
        for p in d.rglob('*'):
            rel = p.relative_to(d)
            if p.name in FORBIDDEN_NAMES or any(part in FORBIDDEN_NAMES for part in rel.parts):
                problems.append(f'{ann}: forbidden file {rel}')
            if p.is_symlink() or (p.is_dir() and p.resolve() != p.absolute().resolve()):
                problems.append(f'{ann}: link {rel}')
            if p.is_file() and not allowed_file(rel, ann):
                problems.append(f'{ann}: file not on the allowlist {rel}')
            if p.resolve() == adj_r or adj_r in p.resolve().parents:
                problems.append(f'{ann}: adjudicator path inside the workspace {rel}')
            if p.is_file() and p.suffix not in VIDEO_EXTS:
                text = p.read_text(encoding='utf-8', errors='ignore')
                # the tool's own code names the hidden column only to strip it from the page
                allowed = {'dataset_video_label'} if rel.parts[0] == 'annotation' else set()
                problems += [f'{ann}: "{t}" in {rel}' for t in FORBIDDEN_TEXT if t in text and t not in allowed]
                if rel.name in ('README.md', 'start_annotation.ps1') or rel.parts[0] == 'labels':   # where an ID could appear
                    problems += [f'{ann}: other annotator ID "{o}" in {rel}' for o in others if re.search(r'\b' + re.escape(o) + r'\b', text)]
            if p.is_file() and p.suffix in VIDEO_EXTS:
                b = p.read_bytes()
                problems += [f'{ann}: "{t}" inside {rel}' for t in (b'squat_good', b'squat_bad', b'subject_') if t in b]
                problems += [f'{ann}: metadata box {m} inside {rel}' for m in mp4_metadata(b)]
        labels = sorted(x.name for x in (d / 'labels').glob('*'))
        if any(n != f'{ann}.json' for n in labels):
            problems.append(f'{ann}: unexpected files in labels/: {labels}')
        wq = pd.read_csv(d / CLIPS)
        if 'dataset_video_label' in wq.columns or wq.peak_depth.notna().any():
            problems.append(f'{ann}: queue holds the dataset label or measurements')
        if d.resolve() in adj_r.parents or adj_r in d.resolve().parents:
            problems.append(f'{ann}: adjudicator folder and workspace are nested')
        if any(d.resolve() in x.resolve().parents or x.resolve() == d.resolve() for x in ws.values() if x != d):
            problems.append(f'{ann}: workspaces are nested')
        if (d / '.git').exists() or any(PROJECT_ROOT.resolve() == x for x in d.resolve().parents):
            problems.append(f'{ann}: inside a git repository')
        print(f'{ann}: {d}  files={sum(1 for x in d.rglob("*") if x.is_file())}  labels={labels or "none"}')
    # both annotators get exactly the same movements and the same video bytes
    sets = [(sha(d / CLIPS), {p.name: sha(p) for p in sorted((d / 'data' / 'videos').glob('*.mp4'))}) for d in ws.values()]
    if len({s[0] for s in sets}) != 1 or any(s[1] != sets[0][1] for s in sets):
        problems.append('the workspaces do not hold identical movements/videos')
    print('\n'.join(problems) if problems else 'verify: no forbidden content found')
    return 1 if problems else 0


def collect(adj: Path, dest: Path) -> int:
    amap = pd.read_csv(adj / 'alias_map.csv').set_index('rep_alias')
    q = pd.read_csv(CAL_QUEUE, dtype={'counter_rep_index': 'Int64'})
    rows = {r['rep_uid']: r for r in q.to_dict('records')}
    for ann, d in workspaces(adj).items():
        src = d / 'labels' / f'{check_annotator(ann)}.json'
        out = dest / f'{ann}.json'
        if not src.exists():
            print(f'{ann}: no labels yet')
            continue
        if out.exists():
            print(f'{ann}: {out} already exists; not overwritten')
            continue
        recs = read_file(src).get('records', {})
        mapped = {}
        for alias, r in recs.items():
            orig = amap.at[alias, 'rep_uid']
            clean = validate({**r, 'rep_uid': orig}, rows[orig])          # restores original video ID etc.
            clean.update({k: r[k] for k in ('annotator_id', 'created_utc', 'updated_utc')})
            clean['workspace_rep_alias'] = alias
            mapped[orig] = clean
        write_file(out, {'annotator_id': ann, 'collected_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'),
                         'source_sha256': sha(src), 'records': mapped})
        out.chmod(0o444)   # the collected copy is read-only
        print(f'{ann}: {len(mapped)} of {len(q)} labels collected -> {out}')
    return 0


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('action', choices=['create', 'verify', 'collect'])
    ap.add_argument('--annotators', default='A1,A2')
    ap.add_argument('--root', type=Path, default=ROOT, help='where the annotator workspaces go')
    ap.add_argument('--adj-dir', type=Path, default=ADJ_ROOT, help='adjudicator-only folder (separate tree)')
    ap.add_argument('--dest', type=Path, default=CAL_DIR / 'labels')
    ap.add_argument('--force', action='store_true', help='rebuild workspaces that have no labels')
    a = ap.parse_args(argv)
    if a.action == 'create':
        anns = [check_annotator(x.strip()) for x in a.annotators.split(',')]
        if len(anns) != 2 or anns[0] == anns[1]:
            ap.error('give exactly two different annotator IDs')
        return create(anns, a.root, a.force, a.adj_dir)
    if a.action == 'verify':
        return verify(a.adj_dir)
    return collect(a.adj_dir, a.dest)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
