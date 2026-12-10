r"""Phase 5 tests: data validation, preprocessing, features, training, loading, prediction, export.

  ml\.venv\Scripts\python -m unittest discover -s training\tests -t . -v      (from the project root)

Needs the Phase 4 processed data and a trained model (training.preprocess, training.train,
training.export_model). Tests that need them are skipped with a clear message if missing.
"""
from __future__ import annotations

import json
import math
import unittest

import joblib
import numpy as np
import pandas as pd

from training.config import (FEATURE_NAMES, FEATURES, IDENTIFIER_COLUMNS, MIN_REPS, PROCESSED, PRODUCTION, SPLITS,
                             FRONTEND_MODEL)
from training.features import rep_observations, rule_flag_share, session_features
from training.predict import load_model
from training.train import candidates

SESSIONS = PROCESSED / 'session_features.csv'
MODEL_JSON = PRODUCTION / 'squat_form_model.json'


def front_rep(i=0, inward=0.02, knee=(110.0, 112.0)):
    return {'view': 'front', 'near_side': None, 'peak_depth': 0.40 + i * 0.01, 'rep_duration_ms': 1200 + 100 * i,
            'descent_ms': 600, 'ascent_ms': 600 + 100 * i, 'key_visibility_mean': 0.95,
            'min_knee_angle_left': knee[0], 'min_knee_angle_right': knee[1], 'max_knee_inward_left': inward,
            'max_knee_inward_right': inward / 2, 'max_hip_tilt_change': -0.02, 'min_hip_angle_left': math.nan,
            'min_hip_angle_right': math.nan, 'max_trunk_lean': math.nan, 'max_hip_below_knee': math.nan,
            'heel_lift': math.nan, 'toe_shift': math.nan}


def side_rep(i=0, side='left'):
    r = {'view': 'side', 'near_side': side, 'peak_depth': 0.45, 'rep_duration_ms': 1300, 'descent_ms': 650,
         'ascent_ms': 650, 'key_visibility_mean': 0.8, 'min_knee_angle_left': math.nan, 'min_knee_angle_right': math.nan,
         'min_hip_angle_left': math.nan, 'min_hip_angle_right': math.nan, 'max_trunk_lean': 38.0 + i,
         'max_hip_below_knee': -0.1, 'max_knee_inward_left': math.nan, 'max_knee_inward_right': math.nan,
         'max_hip_tilt_change': math.nan, 'heel_lift': 0.01, 'toe_shift': 0.0}
    r[f'min_knee_angle_{side}'] = 80.0 + i
    r[f'min_hip_angle_{side}'] = 70.0 + i
    return r


class FeatureTests(unittest.TestCase):
    def test_order_and_names(self):
        f = session_features([front_rep(i) for i in range(3)], 'front')
        self.assertEqual(list(f), FEATURE_NAMES)
        self.assertFalse(set(FEATURE_NAMES) & set(IDENTIFIER_COLUMNS), 'identifiers must never be features')

    def test_front_aggregation(self):
        f = session_features([front_rep(i) for i in range(3)], 'front')
        self.assertEqual(f['view_side'], 0.0)
        self.assertAlmostEqual(f['peak_depth_median'], 0.41)
        self.assertAlmostEqual(f['rep_duration_s_median'], 1.3)
        self.assertAlmostEqual(f['front_knee_angle_median'], 111.0)
        self.assertAlmostEqual(f['front_knee_angle_lr_diff_median'], 2.0)
        self.assertAlmostEqual(f['front_knee_inward_max_median'], 0.02)
        self.assertAlmostEqual(f['front_knee_inward_lr_diff_median'], 0.01)
        self.assertAlmostEqual(f['front_hip_tilt_abs_median'], 0.02)
        for n in FEATURE_NAMES:
            if n.startswith('side_'):
                self.assertTrue(math.isnan(f[n]), n)

    def test_side_uses_near_side_and_even_median(self):
        reps = [side_rep(0, 'right'), side_rep(1, 'right'), side_rep(2, 'right'), side_rep(3, 'right')]
        f = session_features(reps, 'side')
        self.assertEqual(f['view_side'], 1.0)
        self.assertAlmostEqual(f['side_knee_angle_median'], 81.5)  # median of 80..83
        self.assertAlmostEqual(f['side_hip_angle_median'], 71.5)
        self.assertTrue(math.isnan(f['front_knee_angle_median']))

    def test_missing_values_are_skipped_not_zeroed(self):
        reps = [front_rep(0), front_rep(1), front_rep(2)]
        reps[1]['max_knee_inward_left'] = math.nan
        f = session_features(reps, 'front')
        self.assertAlmostEqual(f['front_knee_inward_max_median'], 0.02)

    def test_unsupported_view(self):
        with self.assertRaises(ValueError):
            session_features([front_rep()], 'diagonal')

    def test_rule_observations_match_app_thresholds(self):
        self.assertEqual(rep_observations(front_rep(inward=0.2)), ['knee-inward-left'])
        self.assertIn('knee-angle-uneven', rep_observations(front_rep(knee=(100.0, 115.0))))
        r = side_rep()
        r['max_trunk_lean'] = 50.0
        self.assertEqual(rep_observations(r), ['trunk-lean'])
        self.assertAlmostEqual(rule_flag_share([front_rep(inward=0.2), front_rep(), front_rep(), front_rep()]), 0.25)


@unittest.skipUnless(SESSIONS.exists(), 'run training.preprocess first')
class DataValidationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = pd.read_csv(SESSIONS)
        cls.videos = pd.read_csv(PROCESSED.parent / 'metadata' / 'videos.csv')

    def test_participant_wise_splits(self):
        parts = pd.read_csv(SPLITS / 'participants.csv')
        self.assertEqual(parts.groupby('participant_id').split.nunique().max(), 1)
        self.assertEqual(self.s.groupby('participant_id').split.nunique().max(), 1)

    def test_duplicates_excluded(self):
        dup_sha = self.videos.sha256[self.videos.sha256.duplicated(keep=False)]
        dup_ids = set(self.videos[self.videos.sha256.isin(dup_sha)].video_id)
        self.assertEqual(len(dup_ids), 10)
        inc = self.s[self.s.included]
        self.assertFalse(dup_ids & set(inc.video_id))
        sha = self.videos.set_index('video_id').sha256
        self.assertFalse(sha.loc[inc.video_id].duplicated().any())

    def test_included_sessions_meet_rules(self):
        inc = self.s[self.s.included]
        self.assertTrue((inc.n_reps >= MIN_REPS).all())
        self.assertTrue((inc.usable_share >= 0.8).all())
        self.assertTrue(inc.view.isin(['front', 'side']).all())
        self.assertTrue(inc.label.isin(['good', 'bad']).all())
        self.assertTrue(inc.participant_id.notna().all())

    def test_view_gated_features(self):
        inc = self.s[self.s.included]
        for f in FEATURES:
            if f['views'] in ('front', 'side'):
                other = inc[inc.view != f['views']]
                self.assertTrue(other[f['name']].isna().all(), f['name'])
            if f['views'] == 'all':
                self.assertFalse(inc[f['name']].isna().any(), f['name'])


class PreprocessingTests(unittest.TestCase):
    def test_preprocessing_is_fitted_inside_the_pipeline(self):
        """Imputer/scaler statistics must come from the training rows only."""
        rng = np.random.default_rng(0)
        X_tr = rng.normal(0, 1, (40, len(FEATURE_NAMES)))
        y_tr = np.array([0, 1] * 20)
        X_te = rng.normal(50, 1, (5, len(FEATURE_NAMES)))  # very different test rows
        pipe = candidates()['logistic_regression']
        pipe.fit(X_tr, y_tr)
        pipe.predict_proba(X_te)
        np.testing.assert_allclose(pipe.named_steps['scale'].mean_, X_tr.mean(axis=0))

    def test_all_candidates_train_and_predict_with_missing_values(self):
        rng = np.random.default_rng(1)
        X = rng.normal(0, 1, (30, len(FEATURE_NAMES)))
        X[::3, 6:11] = np.nan
        y = np.array([0, 1, 1] * 10)
        for name, pipe in candidates().items():
            pipe.fit(X, y)
            p = pipe.predict_proba(X)[:, 1]
            self.assertTrue(np.all((p >= 0) & (p <= 1)), name)


@unittest.skipUnless(MODEL_JSON.exists(), 'run training.train and training.export_model first')
class ModelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = load_model()
        cls.spec = json.loads(MODEL_JSON.read_text(encoding='utf-8'))

    def test_reloaded_json_model_matches_sklearn_checkpoint(self):
        pipe = joblib.load(PRODUCTION / 'squat_form_model.joblib')
        s = pd.read_csv(SESSIONS)
        X = s[s.included][FEATURE_NAMES].to_numpy(dtype=float)
        np.testing.assert_allclose(self.model.predict_proba_matrix(X), pipe.predict_proba(X)[:, 1], atol=1e-12)

    def test_onnx_export_checked(self):
        self.assertTrue(self.spec['export_checks']['onnx']['ok'])
        import onnxruntime as ort
        sess = ort.InferenceSession(str(PRODUCTION / 'squat_form_model.onnx'), providers=['CPUExecutionProvider'])
        s = pd.read_csv(SESSIONS)
        X = s[s.included][FEATURE_NAMES].to_numpy(dtype=np.float32)
        p = np.asarray(sess.run(None, {'features': X})[1])[:, 1]
        np.testing.assert_allclose(p, self.model.predict_proba_matrix(X.astype(float)), atol=1e-4)

    def test_schema_version_and_frontend_copy(self):
        self.assertEqual(self.spec['feature_names'], FEATURE_NAMES)
        for k in ('version', 'trained_utc', 'impute_mean', 'scale_mean', 'scale_std', 'coef', 'intercept', 'decision'):
            self.assertIn(k, self.spec)
        self.assertEqual(json.loads(FRONTEND_MODEL.read_text(encoding='utf-8')), self.spec)

    def test_gating(self):
        m = self.model
        self.assertEqual(m.predict_session([front_rep()] * 3, 'diagonal', 1.0).status, 'unsupported-view')
        r = m.predict_session([front_rep()] * 2, 'front', 1.0)
        self.assertEqual((r.status, r.label, r.p_bad), ('insufficient-data', None, None))
        self.assertEqual(m.predict_session([front_rep()] * 5, 'front', 0.5).status, 'insufficient-data')
        broken = [front_rep() for _ in range(4)]
        for b in broken:
            b['max_knee_inward_left'] = b['max_knee_inward_right'] = math.nan
        self.assertEqual(m.predict_session(broken, 'front', 1.0).status, 'insufficient-data')
        side = m.predict_session([side_rep(i) for i in range(4)], 'side', 1.0)
        self.assertEqual(side.status, 'not-reliable-view')
        self.assertIsNone(side.label)
        far = m.predict_session([front_rep(i, inward=5.0) for i in range(4)], 'front', 1.0)
        self.assertEqual(far.status, 'uncertain')

    def test_verdict_only_outside_uncertain_band(self):
        lo, hi = self.spec['decision']['uncertain_band']
        for i in range(4):
            for inward in (0.0, 0.05, 0.1):
                for knee in ((90.0, 92.0), (120.0, 125.0), (140.0, 150.0)):
                    r = self.model.predict_session([front_rep(j, inward, knee) for j in range(3 + i)], 'front', 0.95)
                    if r.status == 'ok':
                        self.assertTrue(r.p_bad <= lo or r.p_bad >= hi)
                        self.assertEqual(r.label, 'bad' if r.p_bad >= 0.5 else 'good')
                        self.assertTrue(r.contributions)


if __name__ == '__main__':
    unittest.main()
