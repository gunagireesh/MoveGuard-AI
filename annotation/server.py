r"""Step 2: local annotation tool (runs only on this computer, no internet needed).

  ml\.venv\Scripts\python -m annotation.server            then open http://127.0.0.1:8765

Serves the review page, the videos (with HTTP range requests so the player can seek) and a
small JSON API that saves labels to data/annotations/labels/<annotator>.json.
It binds to 127.0.0.1 only and serves only the videos listed in the queue.
The dataset's own good/bad video label is never sent to the page, so it cannot bias the reviewer.
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import re
import sys
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import parse_qs, urlparse

from .config import (BOUNDARY_LABELS, CLIP_PADDING_MS, DETECTION_TYPES, FAULT_LABELS, FORM_LABELS, HARD_TO_SEE,
                     LABELS_DIR, NO_FAULT, NO_LABEL_BOUNDARIES, PROJECT_ROOT, QUEUE_CSV, STATIC)
from .export import DISAGREEMENT, consolidate
from .store import (LockedError, ValidationError, adjudications, all_annotators, annotator_records, check_annotator, load_queue,
                    save_adjudication, save_record)

HIDDEN_COLUMNS = ('dataset_video_label', 'video_path')
WRITE_LOCK = Lock()


class App:
    def __init__(self, queue_csv: Path, labels_dir: Path, calibration_annotator: str | None = None):
        # Blind calibration: one fixed annotator per server, no view of anyone else's work, saved labels locked.
        self.blind = calibration_annotator is not None
        self.annotator = check_annotator(calibration_annotator) if self.blind else None
        self.labels_dir = labels_dir
        self.queue = load_queue(queue_csv)
        self.rows = {r['rep_uid']: r for r in self.queue.to_dict('records')}
        self.videos = {r['video_id']: PROJECT_ROOT / r['video_path'] for r in self.rows.values()}

    def public_queue(self, annotator: str | None) -> list[dict]:
        others = {}
        if annotator and not self.blind:
            for a, recs in all_annotators(self.labels_dir).items():
                if a != annotator:
                    for uid in recs:
                        others[uid] = others.get(uid, 0) + 1
        out = []
        for r in self.queue.to_dict('records'):
            d = {k: v for k, v in r.items() if k not in HIDDEN_COLUMNS}
            d['counter_rep_index'] = None if d['counter_rep_index'] is None or str(d['counter_rep_index']) in ('<NA>', 'nan') else int(d['counter_rep_index'])
            d['peak_depth'] = None if d['peak_depth'] != d['peak_depth'] else d['peak_depth']
            d['detection_note'] = '' if not isinstance(d['detection_note'], str) else d['detection_note']
            d['annotated_by_others'] = others.get(r['rep_uid'], 0)
            out.append(d)
        return out

    def disagreements(self) -> list[dict]:
        ann = all_annotators(self.labels_dir)
        adj = adjudications(self.labels_dir)
        final, _ = consolidate(self.queue, ann, adj)
        items = []
        for f in final:
            if f['review_status'] == DISAGREEMENT or (f['review_status'] == 'resolved'):
                items.append({'rep_uid': f['rep_uid'], 'status': f['review_status'], 'differs_in': f['disagreement_fields'],
                              'annotations': [ann[a][f['rep_uid']] for a in f['annotator_ids']],
                              'adjudication': adj.get(f['rep_uid'])})
        return items


def make_handler(app: App):
    class Handler(BaseHTTPRequestHandler):
        server_version = 'MoveGuardAnnotation/1.0'

        def log_message(self, fmt, *args):  # quieter console
            if not str(args[0]).startswith(('GET /video', 'GET /static')):
                sys.stderr.write('%s\n' % (fmt % args))

        def _json(self, obj, status=HTTPStatus.OK):
            body = json.dumps(obj, default=str).encode()
            self.send_response(status)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(body)

        def _file(self, path: Path):
            if not path.is_file():
                return self.send_error(HTTPStatus.NOT_FOUND)
            size = path.stat().st_size
            ctype = mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
            rng = self.headers.get('Range')
            start, end = 0, size - 1
            m = re.match(r'bytes=(\d*)-(\d*)$', rng or '')
            if m and (m.group(1) or m.group(2)):
                if m.group(1):
                    start = int(m.group(1))
                    end = int(m.group(2)) if m.group(2) else size - 1
                else:
                    start = max(0, size - int(m.group(2)))
                if start >= size:
                    self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    self.send_header('Content-Range', f'bytes */{size}')
                    self.end_headers()
                    return
                end = min(end, size - 1)
                self.send_response(HTTPStatus.PARTIAL_CONTENT)
                self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
            else:
                self.send_response(HTTPStatus.OK)
            self.send_header('Content-Type', ctype)
            self.send_header('Accept-Ranges', 'bytes')
            self.send_header('Content-Length', str(end - start + 1))
            self.end_headers()
            with path.open('rb') as f:
                f.seek(start)
                left = end - start + 1
                try:
                    while left > 0:
                        chunk = f.read(min(1 << 16, left))
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                        left -= len(chunk)
                except (ConnectionResetError, BrokenPipeError):
                    pass

        def do_GET(self):
            u = urlparse(self.path)
            qs = parse_qs(u.query)
            try:
                if u.path in ('/', '/index.html'):
                    return self._file(STATIC / 'index.html')
                if u.path.startswith('/static/'):
                    name = u.path[len('/static/'):]
                    if not re.match(r'^[a-z0-9_.-]+$', name):
                        return self.send_error(HTTPStatus.NOT_FOUND)
                    return self._file(STATIC / name)
                if u.path.startswith('/video/'):
                    vid = u.path[len('/video/'):]
                    p = app.videos.get(vid)
                    return self._file(p) if p else self.send_error(HTTPStatus.NOT_FOUND)
                if u.path == '/api/config':
                    return self._json({'form_labels': FORM_LABELS, 'fault_labels': FAULT_LABELS, 'no_fault': NO_FAULT,
                                       'no_label_boundaries': list(NO_LABEL_BOUNDARIES),
                                       'boundary_labels': BOUNDARY_LABELS, 'detection_types': DETECTION_TYPES,
                                       'hard_to_see': HARD_TO_SEE, 'clip_padding_ms': CLIP_PADDING_MS,
                                       'blind_calibration': app.blind, 'fixed_annotator': app.annotator})
                if u.path == '/api/queue':
                    ann = qs.get('annotator', [None])[0]
                    if ann:
                        check_annotator(ann)
                    if app.blind and ann != app.annotator:
                        return self._json({'error': 'this calibration session is for ' + app.annotator}, HTTPStatus.FORBIDDEN)
                    return self._json(app.public_queue(ann))
                if u.path == '/api/annotations':
                    ann = qs.get('annotator', [''])[0]
                    if app.blind and ann != app.annotator:
                        return self._json({'error': 'this calibration session is for ' + app.annotator}, HTTPStatus.FORBIDDEN)
                    return self._json(annotator_records(ann, app.labels_dir))
                if u.path == '/api/disagreements':
                    if app.blind:
                        return self._json({'error': 'not available during blind calibration'}, HTTPStatus.FORBIDDEN)
                    return self._json(app.disagreements())
                return self.send_error(HTTPStatus.NOT_FOUND)
            except ValidationError as e:
                return self._json({'error': str(e)}, HTTPStatus.BAD_REQUEST)

        def do_POST(self):
            u = urlparse(self.path)
            try:
                n = int(self.headers.get('Content-Length', '0'))
                if n > 100_000:
                    return self._json({'error': 'request too large'}, HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
                body = json.loads(self.rfile.read(n) or b'{}')
                rec = body.get('record') or {}
                row = app.rows.get(rec.get('rep_uid'))
                with WRITE_LOCK:
                    if u.path == '/api/annotations':
                        if app.blind and body.get('annotator_id') != app.annotator:
                            return self._json({'error': 'this calibration session is for ' + app.annotator}, HTTPStatus.FORBIDDEN)
                        return self._json(save_record(body.get('annotator_id', ''), rec, row, app.labels_dir, lock_existing=app.blind))
                    if u.path == '/api/adjudicate':
                        if app.blind:
                            return self._json({'error': 'not available during blind calibration'}, HTTPStatus.FORBIDDEN)
                        return self._json(save_adjudication(body.get('adjudicator_id', ''), rec, row, app.labels_dir))
                return self.send_error(HTTPStatus.NOT_FOUND)
            except LockedError as e:
                return self._json({'error': str(e)}, HTTPStatus.CONFLICT)
            except ValidationError as e:
                return self._json({'error': str(e)}, HTTPStatus.BAD_REQUEST)
            except json.JSONDecodeError:
                return self._json({'error': 'invalid JSON'}, HTTPStatus.BAD_REQUEST)

    return Handler


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description='MoveGuard AI rep annotation tool')
    ap.add_argument('--port', type=int, default=8765)
    ap.add_argument('--labels-dir', type=Path, default=LABELS_DIR, help='where label files are saved (default: data/annotations/labels)')
    ap.add_argument('--queue', type=Path, default=QUEUE_CSV)
    ap.add_argument('--calibration-annotator', metavar='ID',
                    help='blind calibration session for this one annotator: no other labels, no adjudication, saved labels locked')
    a = ap.parse_args(argv)
    if not a.queue.exists():
        print('No queue yet. Run: ml\\.venv\\Scripts\\python -m annotation.build_queue')
        return 1
    try:
        app = App(a.queue, a.labels_dir, a.calibration_annotator)
    except ValidationError as e:
        print(e)
        return 1
    missing = [v for v, p in app.videos.items() if not p.exists()]
    if missing:
        print(f'WARNING: {len(missing)} of {len(app.videos)} videos are missing locally (e.g. {missing[0]}).')
    srv = ThreadingHTTPServer(('127.0.0.1', a.port), make_handler(app))
    mode = f'BLIND CALIBRATION for {app.annotator}, ' if app.blind else ''
    print(f'Annotation tool: http://127.0.0.1:{a.port}  ({mode}{len(app.rows)} items, labels in {a.labels_dir})  Ctrl+C to stop')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
