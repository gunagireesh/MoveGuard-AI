r"""Tests for the rep annotation workflow (queue, validation, storage, agreement, export, server).

  ml\.venv\Scripts\python -m unittest discover -s annotation\tests -t . -v      (from the project root)

Label records here are SYNTHETIC test inputs written to a temporary folder. They are never
written to data/annotations/labels/ and are not annotations of the dataset.
"""
from __future__ import annotations

import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

import pandas as pd

from annotation.build_queue import build
from annotation.config import FAULT_LABELS, FORM_LABELS, QUEUE_CSV
from annotation.export import AGREED, AWAITING_SECOND, DISAGREEMENT, RESOLVED, SINGLE, UNLABELLED, run
from annotation.store import ValidationError, all_annotators, save_adjudication, save_record, validate


def make_queue(tmp: Path) -> tuple[Path, pd.DataFrame]:
    q = pd.DataFrame([
        {'rep_uid': 'vidA_m01', 'participant_id': 'subject_901', 'video_id': 'vidA', 'view': 'front', 'split': 'train',
         'rep_number': 1, 'detection': 'counted', 'counter_rep_index': 1, 'detection_note': '', 'start_ms': 1000.0,
         'end_ms': 2500.0, 'clip_start_ms': 600.0, 'clip_end_ms': 2900.0, 'peak_depth': 0.4, 'fps': 15.0,
         'second_review': False, 'dataset_video_label': 'bad', 'video_path': 'none.mp4'},
        {'rep_uid': 'vidA_m02', 'participant_id': 'subject_901', 'video_id': 'vidA', 'view': 'front', 'split': 'train',
         'rep_number': 2, 'detection': 'shallow', 'counter_rep_index': None, 'detection_note': '', 'start_ms': 3000.0,
         'end_ms': 3800.0, 'clip_start_ms': 2600.0, 'clip_end_ms': 4200.0, 'peak_depth': 0.12, 'fps': 15.0,
         'second_review': False, 'dataset_video_label': 'bad', 'video_path': 'none.mp4'},
        {'rep_uid': 'vidB_m01', 'participant_id': 'subject_902', 'video_id': 'vidB', 'view': 'side', 'split': 'test',
         'rep_number': 1, 'detection': 'counted', 'counter_rep_index': 1, 'detection_note': '', 'start_ms': 500.0,
         'end_ms': 2000.0, 'clip_start_ms': 100.0, 'clip_end_ms': 2400.0, 'peak_depth': 0.5, 'fps': 15.0,
         'second_review': True, 'dataset_video_label': 'good', 'video_path': 'none.mp4'},
        {'rep_uid': 'vidB_m02', 'participant_id': 'subject_902', 'video_id': 'vidB', 'view': 'side', 'split': 'test',
         'rep_number': 2, 'detection': 'counted', 'counter_rep_index': 2, 'detection_note': '', 'start_ms': 2500.0,
         'end_ms': 4000.0, 'clip_start_ms': 2100.0, 'clip_end_ms': 4400.0, 'peak_depth': 0.5, 'fps': 15.0,
         'second_review': True, 'dataset_video_label': 'good', 'video_path': 'none.mp4'},
    ])
    p = tmp / 'queue.csv'
    q.to_csv(p, index=False)
    return p, q


def rec(uid, form='good', faults=None, boundary='ok', **kw):
    return {'rep_uid': uid, 'boundary': boundary, 'form_label': form, 'faults': faults or [], **kw}


class QueueTests(unittest.TestCase):
    @unittest.skipUnless(QUEUE_CSV.exists(), 'run annotation.build_queue first')
    def test_real_queue(self):
        q, dup = build()
        self.assertTrue(q.rep_uid.is_unique)
        self.assertTrue(q.view.isin(['front', 'side']).all())
        self.assertFalse(set(dup) & set(q.video_id))
        self.assertEqual(len(dup), 10)
        self.assertTrue((q.start_ms < q.end_ms).all())
        self.assertTrue((q.clip_start_ms <= q.start_ms).all() and (q.clip_end_ms >= q.end_ms).all())
        self.assertTrue(q.participant_id.notna().all() and q.split.notna().all())
        # one split per participant, and every test-participant item gets a second review
        self.assertEqual(q.groupby('participant_id').split.nunique().max(), 1)
        self.assertTrue(q[q.split == 'test'].second_review.all())
        reps = pd.read_csv(Path(QUEUE_CSV).parents[1] / 'processed' / 'reps.csv')
        counted = q[q.detection == 'counted']
        self.assertEqual(len(counted), len(reps[reps.video_id.isin(q.video_id.unique())]))
        # deterministic
        q2, _ = build()
        pd.testing.assert_frame_equal(q, q2)


class ValidationTests(unittest.TestCase):
    row = {'rep_uid': 'x', 'participant_id': 'p', 'video_id': 'v', 'view': 'front', 'rep_number': 1, 'detection': 'counted',
           'start_ms': 100.0, 'end_ms': 900.0}

    def test_valid_and_multiple_faults(self):
        r = validate(rec('x', 'needs_attention', ['lr_asymmetry', 'knees_inward']), self.row)
        self.assertEqual(r['faults'], ['knees_inward', 'lr_asymmetry'])  # vocabulary order
        self.assertEqual(r['participant_id'], 'p')

    def test_fault_is_never_required(self):
        for form in FORM_LABELS:
            if form != 'good':
                validate(rec('x', form, []), self.row)

    def test_rejections(self):
        bad = [rec('x', 'great'), rec('x', 'good', ['knees_inward']), rec('x', 'needs_attention', ['no_observed_fault', 'heel_lift']),
               rec('x', 'needs_attention', ['made_up']), rec('x', boundary='not_a_rep'), rec('x', boundary='adjusted'),
               rec('x', boundary='adjusted', start_ms_adjusted=500, end_ms_adjusted=400), rec('x', boundary='maybe'),
               rec('x', 'needs_attention', ['heel_lift', 'heel_lift'])]
        for b in bad:
            with self.assertRaises(ValidationError, msg=str(b)):
                validate(b, self.row)
        with self.assertRaises(ValidationError):
            validate(rec('y'), None)

    def test_not_a_rep_and_adjusted(self):
        for b in ('not_a_rep', 'incomplete_rep'):
            r = validate({'rep_uid': 'x', 'boundary': b, 'form_label': None, 'faults': []}, self.row)
            self.assertIsNone(r['form_label'])
            with self.assertRaises(ValidationError):
                validate(rec('x', 'needs_attention', ['insufficient_depth'], boundary=b), self.row)
        # a complete shallow rep is labelled like any complete rep
        validate(rec('x', 'needs_attention', ['insufficient_depth']), {**self.row, 'detection': 'shallow'})
        r = validate(rec('x', boundary='adjusted', start_ms_adjusted=50, end_ms_adjusted=950), self.row)
        self.assertEqual((r['start_ms_adjusted'], r['end_ms_adjusted']), (50.0, 950.0))
        r = validate(rec('x', start_ms_adjusted=50, end_ms_adjusted=950), self.row)
        self.assertIsNone(r['start_ms_adjusted'])


class StoreAndExportTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.queue_csv, self.q = make_queue(self.tmp)
        self.rows = {r['rep_uid']: r for r in self.q.to_dict('records')}
        self.labels = self.tmp / 'labels'

    def save(self, ann, r):
        return save_record(ann, r, self.rows.get(r['rep_uid']), self.labels)

    def test_bad_annotator_ids(self):
        for a in ('', 'a b', '../x', 'adjudications', 'x' * 33):
            with self.assertRaises(ValidationError):
                self.save(a, rec('vidA_m01'))

    def test_upsert_keeps_created_time(self):
        a = self.save('ann1', rec('vidA_m01'))
        b = self.save('ann1', rec('vidA_m01', 'uncertain'))
        self.assertEqual(a['created_utc'], b['created_utc'])
        self.assertEqual(all_annotators(self.labels)['ann1']['vidA_m01']['form_label'], 'uncertain')

    def test_statuses_agreement_and_report(self):
        self.save('ann1', rec('vidA_m01', 'needs_attention', ['knees_inward', 'lr_asymmetry'], notes='left knee'))  # single, no 2nd review
        self.save('ann1', rec('vidB_m01', 'good', ['no_observed_fault']))
        self.save('ann2', rec('vidB_m01', 'good', ['no_observed_fault'], review_pass='second'))      # agreed
        self.save('ann1', rec('vidB_m02', 'needs_attention', ['insufficient_depth']))
        self.save('ann2', rec('vidB_m02', 'uncertain', [], review_pass='second'))                   # disagreement
        out = self.tmp / 'out'
        r = run(self.queue_csv, self.labels, out)
        final = {x['rep_uid']: x for x in json.loads((out / 'rep_labels.json').read_text())}
        self.assertEqual(final['vidA_m01']['review_status'], SINGLE)
        self.assertEqual(final['vidA_m01']['fault_labels'], ['knees_inward', 'lr_asymmetry'])
        self.assertEqual(final['vidA_m02']['review_status'], UNLABELLED)
        self.assertEqual(final['vidB_m01']['review_status'], AGREED)
        self.assertEqual(final['vidB_m02']['review_status'], DISAGREEMENT)
        self.assertIsNone(final['vidB_m02']['form_label'])  # no final label until resolved
        self.assertEqual(r['disagreements_open'], 1)
        self.assertEqual(r['form_label_counts'], {'good': 1, 'needs_attention': 1, 'uncertain': 0})
        self.assertEqual(r['fault_counts']['lr_asymmetry'], 1)
        self.assertEqual(r['videos_reviewed'], 2)
        dis = pd.read_csv(out / 'disagreements.csv')
        self.assertEqual(dis.rep_uid.tolist(), ['vidB_m02'])
        self.assertIn('form_label', dis.differs_in.iat[0])
        ag = json.loads((out / 'agreement.json').read_text())[0]
        self.assertEqual(ag['items_in_common'], 2)
        self.assertAlmostEqual(ag['form_agreement'], 0.5)
        # required export fields (Task 4)
        csv = pd.read_csv(out / 'rep_labels.csv')
        for col in ('participant_id', 'video_id', 'view', 'rep_number', 'start_ms', 'end_ms', 'form_label', 'fault_labels',
                    'annotator_ids', 'review_status', 'annotation_notes'):
            self.assertIn(col, csv.columns)
        # resolve
        with self.assertRaises(ValidationError):
            save_adjudication('lead', rec('vidB_m02', 'uncertain'), self.rows['vidB_m02'], self.labels)  # needs a note
        save_adjudication('lead', rec('vidB_m02', 'uncertain', resolution_note='depth not visible'), self.rows['vidB_m02'], self.labels)
        r = run(self.queue_csv, self.labels, out)
        final = {x['rep_uid']: x for x in json.loads((out / 'rep_labels.json').read_text())}
        self.assertEqual(final['vidB_m02']['review_status'], RESOLVED)
        self.assertEqual(r['uncertain_repetitions'], 1)
        self.assertEqual(r['disagreements_open'], 0)

    def test_second_review_pending(self):
        self.save('ann1', rec('vidB_m01'))
        run(self.queue_csv, self.labels, self.tmp / 'out')
        final = {x['rep_uid']: x for x in json.loads((self.tmp / 'out' / 'rep_labels.json').read_text())}
        self.assertEqual(final['vidB_m01']['review_status'], AWAITING_SECOND)
        self.assertIsNone(final['vidB_m01']['form_label'])

    def test_empty_report_says_zero(self):
        r = run(self.queue_csv, self.labels, self.tmp / 'out')
        self.assertEqual(r['items_with_any_annotation'], 0)
        self.assertEqual(sum(r['form_label_counts'].values()), 0)
        self.assertIn('No repetitions have been annotated yet', (self.tmp / 'out' / 'ANNOTATION_REPORT.md').read_text())


class CalibrationProgressSchemaTests(unittest.TestCase):
    @unittest.skipUnless(QUEUE_CSV.exists(), 'run annotation.build_queue first')
    def test_calibration_batch(self):
        from annotation.calibration_batch import build as build_cal
        b, key = build_cal()
        self.assertTrue(30 <= len(b) <= 40)
        self.assertEqual(set(b.view), {'front', 'side'})
        self.assertEqual(set(b.split), {'train'})               # val/test never used for calibration
        self.assertTrue(b.second_review.all())
        self.assertEqual(set(b.detection), {'counted', 'shallow', 'cancelled'})
        self.assertLessEqual(b.video_id.value_counts().max(), 2)
        self.assertEqual(list(b.rep_uid), list(key.rep_uid))
        self.assertNotIn('dataset_video_label', b.columns)   # only in the key, which is not written by the batch
        q = pd.read_csv(QUEUE_CSV).set_index('rep_uid')
        for col in ('participant_id', 'video_id', 'start_ms', 'end_ms', 'video_path', 'rep_number'):  # original references preserved
            self.assertTrue((q.loc[b.rep_uid, col].values == b[col].values).all(), col)
        b2, _ = build_cal()
        pd.testing.assert_frame_equal(b, b2)

    def test_progress(self):
        from annotation.progress import markdown, progress
        tmp = Path(tempfile.mkdtemp())
        queue_csv, q = make_queue(tmp)
        rows = {r['rep_uid']: r for r in q.to_dict('records')}
        labels = tmp / 'labels'
        p = progress(queue_csv, labels)
        self.assertEqual((p['overall']['completed'], p['overall']['pending']), (0, 4))
        self.assertIn('No repetitions have been annotated yet', markdown(p))
        save_record('ann1', rec('vidA_m01', 'uncertain'), rows['vidA_m01'], labels)
        save_record('ann1', {'rep_uid': 'vidA_m02', 'boundary': 'incomplete_rep', 'form_label': None, 'faults': []}, rows['vidA_m02'], labels)
        save_record('ann1', rec('vidB_m01'), rows['vidB_m01'], labels)            # needs second review
        p = progress(queue_csv, labels)
        self.assertEqual(p['overall'], {'items': 4, 'completed': 2, 'pending': 2, 'uncertain': 1, 'incomplete_or_not_a_rep': 1})
        self.assertEqual(p['review_status']['awaiting_second_review'], 1)
        self.assertEqual(p['per_annotator']['ann1']['incomplete_rep'], 1)


class ServerTests(unittest.TestCase):
    def setUp(self):
        from annotation.server import App, make_handler
        self.tmp = Path(tempfile.mkdtemp())
        queue_csv, _ = make_queue(self.tmp)
        self.srv = ThreadingHTTPServer(('127.0.0.1', 0), make_handler(App(queue_csv, self.tmp / 'labels')))
        self.base = f'http://127.0.0.1:{self.srv.server_address[1]}'
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()

    def get(self, path):
        with urllib.request.urlopen(self.base + path) as r:  # noqa: S310 (local test server)
            return json.loads(r.read())

    def post(self, path, body):
        req = urllib.request.Request(self.base + path, json.dumps(body).encode(), {'Content-Type': 'application/json'})
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read())

    def test_queue_hides_dataset_label_and_paths(self):
        q = self.get('/api/queue')
        self.assertEqual(len(q), 4)
        self.assertNotIn('dataset_video_label', q[0])
        self.assertNotIn('video_path', q[0])
        self.assertEqual(set(self.get('/api/config')['fault_labels']), set(FAULT_LABELS))

    def test_save_blind_and_errors(self):
        self.post('/api/annotations', {'annotator_id': 'ann1', 'record': rec('vidB_m01')})
        self.assertIn('vidB_m01', self.get('/api/annotations?annotator=ann1'))
        self.assertEqual(self.get('/api/annotations?annotator=ann2'), {})  # others' labels are not served per annotator
        q = {x['rep_uid']: x for x in self.get('/api/queue?annotator=ann2')}
        self.assertEqual(q['vidB_m01']['annotated_by_others'], 1)
        with self.assertRaises(urllib.error.HTTPError) as e:
            self.post('/api/annotations', {'annotator_id': 'ann1', 'record': rec('vidB_m01', 'good', ['heel_lift'])})
        self.assertEqual(e.exception.code, 400)
        for bad in ('/video/../../CLAUDE.md', '/static/../server.py', '/video/unknown'):
            with self.assertRaises(urllib.error.HTTPError) as e:
                urllib.request.urlopen(self.base + bad)
            self.assertEqual(e.exception.code, 404)


if __name__ == '__main__':
    unittest.main()


class BlindCalibrationTests(unittest.TestCase):
    """Blind calibration server: one annotator per session, others' work invisible, saved labels locked."""

    def setUp(self):
        from annotation.server import App, make_handler
        self.tmp = Path(tempfile.mkdtemp())
        self.queue_csv, self.q = make_queue(self.tmp)
        self.labels = self.tmp / 'labels'
        self.rows = {r['rep_uid']: r for r in self.q.to_dict('records')}
        save_record('cal_b', rec('vidA_m01', 'needs_attention', ['knees_inward']), self.rows['vidA_m01'], self.labels)  # the other annotator
        self.srv = ThreadingHTTPServer(('127.0.0.1', 0), make_handler(App(self.queue_csv, self.labels, 'cal_a')))
        self.base = f'http://127.0.0.1:{self.srv.server_address[1]}'
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()

    def call(self, path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(self.base + path, data, {'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(req) as r:  # noqa: S310 (local test server)
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b'{}')

    def test_blind(self):
        self.assertEqual(self.call('/api/config')[1]['fixed_annotator'], 'cal_a')
        self.assertEqual(self.call('/api/annotations?annotator=cal_b')[0], 403)       # cannot read the other annotator
        self.assertEqual(self.call('/api/disagreements')[0], 403)
        self.assertEqual(self.call('/api/queue?annotator=cal_b')[0], 403)
        st, q = self.call('/api/queue?annotator=cal_a')
        self.assertEqual(st, 200)
        self.assertTrue(all(x['annotated_by_others'] == 0 for x in q))             # not even which items were done
        self.assertEqual(self.call('/api/annotations', {'annotator_id': 'cal_b', 'record': rec('vidA_m02', 'uncertain')})[0], 403)
        self.assertEqual(self.call('/api/adjudicate', {'adjudicator_id': 'cal_a', 'record': rec('vidA_m01', 'uncertain', resolution_note='x')})[0], 403)

    def test_locked_originals(self):
        self.assertEqual(self.call('/api/annotations', {'annotator_id': 'cal_a', 'record': rec('vidA_m01', 'good', ['no_observed_fault'])})[0], 200)
        st, body = self.call('/api/annotations', {'annotator_id': 'cal_a', 'record': rec('vidA_m01', 'uncertain')})
        self.assertEqual(st, 409)
        self.assertEqual(all_annotators(self.labels)['cal_a']['vidA_m01']['form_label'], 'good')
        self.assertEqual(all_annotators(self.labels)['cal_b']['vidA_m01']['form_label'], 'needs_attention')  # untouched


class CalibrationReportTests(unittest.TestCase):
    def test_report(self):
        from annotation.calibration_report import markdown, report
        tmp = Path(tempfile.mkdtemp())
        queue_csv, q = make_queue(tmp)
        rows = {r['rep_uid']: r for r in q.to_dict('records')}
        labels = tmp / 'labels'
        A = {'vidA_m01': rec('vidA_m01', 'needs_attention', ['knees_inward']),
             'vidA_m02': rec('vidA_m02', 'good', ['no_observed_fault']),                      # shallow candidate, complete, no depth fault
             'vidB_m01': rec('vidB_m01', 'good', ['no_observed_fault']),
             'vidB_m02': {'rep_uid': 'vidB_m02', 'boundary': 'incomplete_rep', 'form_label': None, 'faults': []}}
        B = {'vidA_m01': rec('vidA_m01', 'needs_attention', ['knees_inward', 'lr_asymmetry']),
             'vidA_m02': rec('vidA_m02', 'needs_attention', ['insufficient_depth']),
             'vidB_m01': rec('vidB_m01', 'good', ['no_observed_fault']),
             'vidB_m02': {'rep_uid': 'vidB_m02', 'boundary': 'not_a_rep', 'form_label': None, 'faults': []}}
        for uid in list(A)[:3]:
            save_record('A1', A[uid], rows[uid], labels)
            save_record('A2', B[uid], rows[uid], labels)
        r, dis = report(queue_csv, labels, ('A1', 'A2'))
        self.assertFalse(r['both_finished'])
        self.assertIn('Not final', markdown(r, dis))
        save_record('A1', A['vidB_m02'], rows['vidB_m02'], labels)
        save_record('A2', B['vidB_m02'], rows['vidB_m02'], labels)
        r, dis = report(queue_csv, labels, ('A1', 'A2'))
        self.assertTrue(r['both_finished'])
        self.assertEqual(r['movement_status']['agreement'], 0.75)
        self.assertEqual(r['form']['items_both_complete'], 3)
        self.assertAlmostEqual(r['form']['agreement'], 2 / 3, places=3)
        self.assertIsNotNone(r['form']['cohen_kappa'])
        self.assertEqual(r['faults']['knees_inward']['agreement'], 1.0)
        self.assertEqual(r['faults']['lr_asymmetry']['ticked_by'], {'A1': 0, 'A2': 1})
        self.assertEqual(r['shallow_rule_check'], [{'rep_uid': 'vidA_m02', 'annotator': 'A1'}])
        self.assertEqual(sorted(dis.rep_uid), ['vidA_m01', 'vidA_m02', 'vidB_m02'])
        self.assertIn('movement_status', dis.set_index('rep_uid').at['vidB_m02', 'differs_in'])


class WorkspaceTests(unittest.TestCase):
    """Per-annotator calibration workspaces: no git, no key, neutral names, isolated labels, collect restores IDs."""

    @unittest.skipUnless((Path(QUEUE_CSV).parent / 'calibration' / 'calibration_queue.csv').exists(), 'build the calibration batch first')
    def test_create_verify_collect(self):
        import io
        import shutil
        from contextlib import redirect_stdout

        from annotation import calibration_workspaces as cw
        root = Path(tempfile.mkdtemp()) / 'ws'
        adj = root.parent / 'adj'
        with redirect_stdout(io.StringIO()):
            self.assertEqual(cw.create(['wa', 'wb'], root, force=False, adj=adj), 0)
        ws = cw.workspaces(adj)
        for ann, d in ws.items():
            self.assertFalse((d / '.git').exists())
            names = {p.name for p in d.rglob('*')}
            self.assertFalse(names & {'calibration_key.csv', 'calibration_batch.py', 'calibration_report.py', 'rep_queue.csv', 'reps.csv'})
            self.assertFalse((d / 'data' / 'calibration_queue.csv').exists())
            wq = pd.read_csv(d / cw.CLIPS)
            self.assertEqual(len(wq), 36)
            self.assertTrue(wq.rep_uid.str.match(r'^cal_\d\d$').all() and wq.video_id.str.match(r'^video_\d\d$').all())
            self.assertFalse(wq.video_id.str.contains('good|bad').any())
            self.assertTrue(wq.peak_depth.isna().all())
            self.assertTrue(set(wq.participant_id) <= set(pd.read_csv(QUEUE_CSV).participant_id))
            self.assertIn(f'--calibration-annotator {ann}', (d / 'start_annotation.ps1').read_text())
        self.assertTrue((adj / 'calibration_key.csv').exists())
        # one label in workspace A, then collect restores the original IDs and never overwrites
        from annotation.store import save_record
        wq = pd.read_csv(ws['wa'] / cw.CLIPS)
        row = wq.iloc[0].to_dict()
        save_record('wa', rec(row['rep_uid'], 'uncertain'), row, ws['wa'] / 'labels', lock_existing=True)
        with redirect_stdout(io.StringIO()):
            self.assertEqual(cw.verify(adj), 0)
            dest = root.parent / 'collected'
            cw.collect(adj, dest)
        got = json.loads((dest / 'wa.json').read_text())['records']
        amap = pd.read_csv(adj / 'alias_map.csv').set_index('rep_alias')
        orig = amap.at[row['rep_uid'], 'rep_uid']
        self.assertEqual(list(got), [orig])
        self.assertEqual(got[orig]['video_id'], amap.at[row['rep_uid'], 'video_id'])
        self.assertFalse((dest / 'wb.json').exists())
        # verify catches a planted key or another annotator's file
        shutil.copy(adj / 'calibration_key.csv', ws['wb'] / 'data' / 'calibration_key.csv')
        (ws['wb'] / 'labels' / 'wa.json').write_text('{}')
        (ws['wb'] / 'preview.png').write_bytes(b'x')
        with redirect_stdout(io.StringIO()) as out:
            self.assertEqual(cw.verify(adj), 1)
        self.assertIn('preview.png', out.getvalue())
        self.assertIn('calibration_key.csv', out.getvalue())
        self.assertIn('unexpected files in labels', out.getvalue())
        (dest / 'wa.json').chmod(0o666)
        shutil.rmtree(root.parent)
