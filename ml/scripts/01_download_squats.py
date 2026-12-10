r"""Step 1: download the bodyweight squat videos from the official Mendeley archive.

The archive "Dataset Exercise-wise.zip" is 3.1 GB and holds all seven exercises.
Only the squat videos (about 0.5 GB) are needed, so this script reads the ZIP's
file list over HTTP Range requests and extracts only the squat members. zipfile
checks every member's CRC-32, so each video is byte-identical to the original.

Output (original archive paths preserved):
  data/raw/Dataset Exercise-wise/squat/<good|bad>/<view>/subject_XXX_squat_<label>_<view>.mp4
  data/raw/README_dataset.md                 official dataset README
  data/raw/archive_listing.csv               every entry of the full archive (all exercises)
  data/raw/download_log.json                 what was downloaded, when, and verification results

Re-running skips videos that are already present with the right size and CRC.

  python ml/scripts/01_download_squats.py
"""
from __future__ import annotations

import csv
import datetime as dt
import json
import struct
import time
import sys
import urllib.request
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DATASET, RAW, ensure_dirs  # noqa: E402
from remote_zip import USER_AGENT, HttpRangeFile  # noqa: E402


def crc32_file(path: Path) -> int:
    crc = 0
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            crc = zlib.crc32(chunk, crc)
    return crc & 0xFFFFFFFF


CHUNK = 256 * 1024
# Each connection to the storage server is slow (about 0.25 MB/s here); several in parallel are faster.
WORKERS = 6


def fetch_range(remote: HttpRangeFile, start: int, length: int, dest: Path, attempts: int = 30) -> None:
    """Stream bytes [start, start+length) into dest, resuming after network errors."""
    for attempt in range(attempts):
        have = dest.stat().st_size if dest.exists() else 0
        if have >= length:
            return
        req = urllib.request.Request(remote.url, headers={'Range': f'bytes={start + have}-{start + length - 1}', 'User-Agent': USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=60) as r, dest.open('ab') as f:
                if r.status != 206:
                    raise IOError(f'HTTP {r.status}')
                while chunk := r.read(CHUNK):
                    f.write(chunk)
                    remote.bytes_downloaded += len(chunk)
        except Exception as e:  # noqa: BLE001  network hiccup: resume from what we have
            print(f'    retry {attempt + 1}: {e}', flush=True)
            time.sleep(min(30, 2 + attempt * 2))
    if (dest.stat().st_size if dest.exists() else 0) < length:
        raise IOError('download incomplete after retries')


def read_bytes(remote: HttpRangeFile, start: int, length: int) -> bytes:
    """Thread-safe small range read (does not touch the shared file position)."""
    for attempt in range(10):
        req = urllib.request.Request(remote.url, headers={'Range': f'bytes={start}-{start + length - 1}', 'User-Agent': USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception:  # noqa: BLE001
            time.sleep(2 + attempt * 2)
    raise IOError('could not read local header')


def fetch_member(remote: HttpRangeFile, info: zipfile.ZipInfo, out: Path) -> None:
    """Download one member's compressed bytes (resumable), then inflate and verify CRC-32 and size."""
    header = read_bytes(remote, info.header_offset, 30)
    if header[:4] != b'PK':
        raise IOError('bad local header')
    name_len, extra_len = struct.unpack('<HH', header[26:30])
    data_start = info.header_offset + 30 + name_len + extra_len
    comp = out.with_suffix(out.suffix + '.compressed.part')
    fetch_range(remote, data_start, info.compress_size, comp)
    tmp = out.with_suffix(out.suffix + '.part')
    crc = size = 0
    with comp.open('rb') as src, tmp.open('wb') as dst:
        inflater = zlib.decompressobj(-15) if info.compress_type == zipfile.ZIP_DEFLATED else None
        if info.compress_type not in (zipfile.ZIP_DEFLATED, zipfile.ZIP_STORED):
            raise IOError(f'unsupported compression {info.compress_type}')
        while block := src.read(1 << 20):
            data = inflater.decompress(block) if inflater else block
            crc = zlib.crc32(data, crc)
            size += len(data)
            dst.write(data)
        if inflater:
            data = inflater.flush()
            crc = zlib.crc32(data, crc)
            size += len(data)
            dst.write(data)
    if (crc & 0xFFFFFFFF) != info.CRC or size != info.file_size:
        tmp.unlink(missing_ok=True)
        comp.unlink(missing_ok=True)
        raise IOError('CRC or size mismatch: the download was corrupted')
    tmp.replace(out)
    comp.unlink(missing_ok=True)


def main() -> int:
    ensure_dirs()
    started = dt.datetime.now().isoformat(timespec='seconds')

    req = urllib.request.Request(DATASET['readme_url'], headers={'User-Agent': USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as r:
        (RAW / 'README_dataset.md').write_bytes(r.read())

    remote = HttpRangeFile(DATASET['archive_url'])
    if remote.size != DATASET['archive_size']:
        print(f'WARNING: archive size {remote.size} differs from the published {DATASET["archive_size"]}')
    archive = zipfile.ZipFile(remote)
    infos = archive.infolist()

    with (RAW / 'archive_listing.csv').open('w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['path', 'size_bytes', 'compressed_bytes', 'crc32'])
        for i in infos:
            w.writerow([i.filename, i.file_size, i.compress_size, f'{i.CRC:08x}'])

    squat = [i for i in infos if not i.is_dir() and '/squat/' in i.filename and i.filename.lower().endswith('.mp4')]
    other_in_squat = [i.filename for i in infos if not i.is_dir() and '/squat/' in i.filename and not i.filename.lower().endswith('.mp4')]
    total = sum(i.file_size for i in squat)
    print(f'Archive: {DATASET["archive_name"]} ({remote.size:,} bytes, {len(infos)} entries)')
    print(f'Squat videos: {len(squat)} files, {total:,} bytes')

    results = []
    todo = []
    for info in squat:
        out = RAW / info.filename
        if out.exists() and out.stat().st_size == info.file_size and crc32_file(out) == info.CRC:
            results.append({'path': info.filename, 'status': 'already present'})
        else:
            out.parent.mkdir(parents=True, exist_ok=True)
            todo.append(info)
    print(f'Already present: {len(results)}. To download: {len(todo)} ({sum(i.compress_size for i in todo):,} bytes), {WORKERS} at a time.', flush=True)

    def work(info: zipfile.ZipInfo) -> dict:
        try:
            fetch_member(remote, info, RAW / info.filename)
            return {'path': info.filename, 'status': 'downloaded'}
        except Exception as e:  # keep going, report at the end
            return {'path': info.filename, 'status': f'FAILED: {e}'}

    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        for n, res in enumerate(pool.map(work, todo), 1):
            results.append(res)
            print(f'[{n}/{len(todo)}] {res["status"]}: {Path(res["path"]).name}', flush=True)

    failed = [r for r in results if r['status'] not in ('downloaded', 'already present')]
    log = {
        'dataset': DATASET,
        'started': started,
        'finished': dt.datetime.now().isoformat(timespec='seconds'),
        'method': 'Resumable HTTP Range download of the squat members only, inflated locally; each video verified against the archive CRC-32 and size',
        'archive_entries': len(infos),
        'squat_videos_in_archive': len(squat),
        'squat_bytes': total,
        'non_video_files_in_squat_folder': other_in_squat,
        'bytes_transferred_this_run_approx': remote.bytes_downloaded,
        'failed': failed,
        'files': results,
        'note': 'The full archive SHA-256 cannot be checked because the whole archive was not downloaded.',
    }
    (RAW / 'download_log.json').write_text(json.dumps(log, indent=2), encoding='utf-8')
    print(f'Transferred {remote.bytes_downloaded:,} bytes. Verified: {len(results) - len(failed)} of {len(results)}. Failed: {len(failed)}')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
