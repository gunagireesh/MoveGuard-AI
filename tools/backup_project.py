"""Backup of the MoveGuard AI project (source, config, assets, docs) into backups/<name>/ plus a verified ZIP.

Usage (PowerShell, from the project root):
    python tools/backup_project.py --name MoveGuard_AI_Pre_Phase4_Backup_2026-12-09

Never modifies or deletes project files. Refuses to overwrite an existing backup.
"""
from __future__ import annotations

import argparse
import datetime as dt
import fnmatch
import hashlib
import os
import shutil
import sys
import zipfile
from pathlib import Path

EXCLUDED_DIRS = {
    'node_modules': 'installed packages, restored with "npm install"',
    '.git': 'version control data',
    'dist': 'build output, recreated by "npm run build"',
    'build': 'build output',
    'backups': 'previous backups (never back up a backup)',
    'data': 'dataset files (large, downloaded separately)',
    '__pycache__': 'Python cache',
    '.pytest_cache': 'test cache',
    '.mypy_cache': 'type-check cache',
    '.ruff_cache': 'lint cache',
    '.cache': 'tool cache',
    '.vite': 'Vite cache',
    '.tmp': 'temporary files',
    '.venv': 'Python virtual environment',
    'venv': 'Python virtual environment',
    'env': 'Python virtual environment',
}
# Relative paths (posix) of generated folders.
EXCLUDED_PATHS = {
    'frontend/public/mediapipe': 'MediaPipe WASM runtime, regenerated from node_modules by scripts/copy-mediapipe-wasm.mjs',
}
SECRET_PATTERNS = ['.env', '.env.*', '*.pem', '*.key', '*.p12', '*.pfx', 'credentials*.json', '*secret*', 'id_rsa*']
SAFE_EXAMPLES = ['.env.example', '.env.sample', '.env.template']
TEMP_PATTERNS = ['*.log', '*.tmp', '*.tsbuildinfo', 'Thumbs.db', '.DS_Store', '*.pyc']


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def collect(root: Path):
    files: list[Path] = []
    excluded: list[tuple[str, str]] = []
    for dirpath, dirnames, filenames in os.walk(root):
        d = Path(dirpath)
        rel_dir = d.relative_to(root).as_posix()
        keep = []
        for name in sorted(dirnames):
            rel = f'{rel_dir}/{name}'.lstrip('./') if rel_dir != '.' else name
            if name in EXCLUDED_DIRS:
                excluded.append((rel + '/', EXCLUDED_DIRS[name]))
            elif rel in EXCLUDED_PATHS:
                excluded.append((rel + '/', EXCLUDED_PATHS[rel]))
            else:
                keep.append(name)
        dirnames[:] = keep
        for name in sorted(filenames):
            p = d / name
            rel = p.relative_to(root).as_posix()
            if name not in SAFE_EXAMPLES and any(fnmatch.fnmatch(name, pat) for pat in SECRET_PATTERNS):
                excluded.append((rel, 'possible secret or credential'))
            elif any(fnmatch.fnmatch(name, pat) for pat in TEMP_PATTERNS):
                excluded.append((rel, 'temporary or cache file'))
            else:
                files.append(p)
    return files, excluded


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.', help='project root (default: current folder)')
    ap.add_argument('--name', required=True, help='backup folder name')
    ap.add_argument('--status', default='', help='one-line project status for the manifest')
    args = ap.parse_args()

    root = Path(args.root).resolve()
    backups = root / 'backups'
    dest = backups / args.name
    zip_path = backups / f'{args.name}.zip'
    if dest.exists() or zip_path.exists():
        print(f'ERROR: {dest} or {zip_path} already exists. Nothing was changed.')
        return 1

    files, excluded = collect(root)
    if not files:
        print('ERROR: no files found')
        return 1

    dest.mkdir(parents=True)
    records = []
    for src in files:
        rel = src.relative_to(root)
        out = dest / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, out)
        records.append((rel.as_posix(), src.stat().st_size, sha256(src)))

    # Verify the folder copy against the originals.
    copy_errors = [r for r, size, h in records if sha256(dest / r) != h]

    now = dt.datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    total = sum(s for _, s, _ in records)
    lines = [
        'MoveGuard AI project backup',
        f'Created: {now} (local time)',
        f'Source: {root}',
        f'Backup folder: {dest}',
        f'ZIP archive: {zip_path}',
        f'Project status: {args.status}',
        f'Files backed up: {len(records)} ({total:,} bytes), not counting this manifest',
        '',
        'Restore: copy the folder contents back, then run "npm install" inside frontend/ (node_modules is not included).',
        '',
        'EXCLUDED (path: reason)',
        *[f'  {p}: {why}' for p, why in excluded],
        '',
        'FILES (size in bytes, sha256, path)',
        *[f'  {s:>10}  {h}  {r}' for r, s, h in records],
        '',
    ]
    manifest = dest / 'backup_manifest.txt'
    manifest.write_text('\n'.join(lines), encoding='utf-8')

    # ZIP the backup folder (the ZIP lives next to the folder, not inside it).
    folder_files = sorted(p for p in dest.rglob('*') if p.is_file())
    with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p in folder_files:
            z.write(p, f'{args.name}/{p.relative_to(dest).as_posix()}')

    # Verify: the archive opens, every CRC checks, and the contents match the folder byte for byte.
    problems: list[str] = []
    with zipfile.ZipFile(zip_path) as z:
        bad = z.testzip()
        if bad:
            problems.append(f'CRC error in {bad}')
        names = {n for n in z.namelist() if not n.endswith('/')}
        expected = {f'{args.name}/{p.relative_to(dest).as_posix()}' for p in folder_files}
        if names != expected:
            problems.append(f'file list differs: missing {sorted(expected - names)[:5]}, extra {sorted(names - expected)[:5]}')
        for p in folder_files:
            n = f'{args.name}/{p.relative_to(dest).as_posix()}'
            if n in names and hashlib.sha256(z.read(n)).hexdigest() != sha256(p):
                problems.append(f'content differs: {n}')
    problems += [f'copy differs from original: {r}' for r in copy_errors]

    print(f'Backup folder : {dest}')
    print(f'ZIP archive   : {zip_path}')
    print(f'Files copied  : {len(records)} (+ backup_manifest.txt = {len(folder_files)} files in the folder)')
    print(f'Folder size   : {total + manifest.stat().st_size:,} bytes')
    print(f'ZIP size      : {zip_path.stat().st_size:,} bytes')
    print('Excluded      :')
    for p, why in excluded:
        print(f'  {p}: {why}')
    if problems:
        print('VERIFICATION FAILED:')
        for p in problems:
            print('  ' + p)
        return 2
    print(f'VERIFICATION PASSED: ZIP opens, all CRCs valid, {len(folder_files)} files match the folder byte for byte, and the copies match the originals.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
