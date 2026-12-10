r"""Unit tests for ml/scripts/squat_features.py (the Python port of the app's Phase 3 maths).

  ml\.venv\Scripts\python -m unittest discover -s ml\tests -v
"""
import math
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from squat_features import RepCounter, Smoother, angle_at, body_full, inclination_from_vertical, measure_frame  # noqa: E402

W, H = 1280, 720


def hip_height(q):  # same stick figure as the TypeScript test fixtures
    return 150 * math.cos(math.radians(35 * q)) + 150 * math.cos(math.radians(95 * q))


def schedule(reps, depth=1.0, stand=800, down=1000, hold=300, up=1000):
    cycle = stand + down + hold + up
    total = reps * cycle + stand

    def q(t):
        c = t % cycle
        if t >= reps * cycle or c < stand:
            return 0.0
        if c < stand + down:
            return depth * (1 - math.cos((c - stand) / down * math.pi)) / 2
        if c < stand + down + hold:
            return depth
        return depth * (1 + math.cos((c - stand - down - hold) / up * math.pi)) / 2
    return q, total


def run(seq, total):
    c = RepCounter()
    t = 0.0
    while t <= total:
        c.update(seq(t), t)
        t += 1000 / 30
    return c


def front_pose(q=0.0, valgus_left=0.0):
    """33x4 array (normalised x, y, z, visibility) of a person facing the camera."""
    lm = np.zeros((33, 4))
    lm[:, 3] = 0.95
    mid = W / 2
    ank_y = 680
    knee_y = ank_y - 150 * math.cos(math.radians(35 * q))
    hip_y = knee_y - 150 * math.cos(math.radians(95 * q))
    sh_y = hip_y - 250 * math.cos(math.radians(40 * q))
    pts = {23: (mid + 55, hip_y), 24: (mid - 55, hip_y), 25: (mid + 68 - valgus_left * q, knee_y), 26: (mid - 68, knee_y),
           27: (mid + 75, ank_y), 28: (mid - 75, ank_y), 29: (mid + 70, ank_y + 12), 30: (mid - 70, ank_y + 12),
           31: (mid + 85, ank_y + 25), 32: (mid - 85, ank_y + 25), 11: (mid + 110, sh_y), 12: (mid - 110, sh_y)}
    for i in range(33):
        x, y = pts.get(i, (mid, sh_y - 70 if i <= 10 else sh_y + 80))
        lm[i, 0], lm[i, 1] = x / W, y / H
    return lm


class Geometry(unittest.TestCase):
    def test_angles(self):
        self.assertAlmostEqual(angle_at((0, -1), (0, 0), (1, 0)), 90)
        self.assertAlmostEqual(angle_at((0, -1), (0, 0), (0, 1)), 180)
        self.assertTrue(math.isnan(angle_at((0, 0), (0, 0), (1, 1))))
        self.assertAlmostEqual(inclination_from_vertical((0, 100), (100, 0)), 45)
        self.assertAlmostEqual(inclination_from_vertical((10, 100), (10, 0)), 0)

    def test_smoother(self):
        s = Smoother(100)
        s.push(0, 0)
        v = 0
        for t in range(33, 1000, 33):
            v = s.push(10, t)
        self.assertAlmostEqual(v, 10, places=1)
        self.assertTrue(math.isnan(s.push(math.nan, 1000)))


class Reps(unittest.TestCase):
    def test_five_squats(self):
        q, total = schedule(5)
        self.assertEqual(run(lambda t: hip_height(q(t)), total).count, 5)

    def test_noise_does_not_double_count(self):
        rng = np.random.default_rng(7)
        q, total = schedule(5)
        self.assertEqual(run(lambda t: hip_height(q(t)) + rng.uniform(-3, 3), total).count, 5)

    def test_shallow_not_counted(self):
        q, total = schedule(3, 0.45)
        c = run(lambda t: hip_height(q(t)), total)
        self.assertEqual(c.count, 0)
        self.assertEqual(sum(e['type'] == 'shallow' for e in c.events), 3)

    def test_tracking_lost_cancels_rep(self):
        q, total = schedule(3)
        c = run(lambda t: math.nan if 3100 + 1400 < t < 3100 + 2400 else hip_height(q(t)), total)
        self.assertEqual(c.count, 2)
        self.assertTrue(any(e.get('reason') == 'tracking-lost' for e in c.events))

    def test_rep_timing(self):
        q, total = schedule(1)
        c = run(lambda t: hip_height(q(t)), total)
        rep = [e for e in c.events if e['type'] == 'rep'][0]
        self.assertLess(rep['start_ms'], rep['bottom_ms'])
        self.assertLess(rep['bottom_ms'], rep['end_ms'])
        self.assertGreater(rep['peak_depth'], 0.55)


class Frames(unittest.TestCase):
    def test_front_measures_both_knees_and_no_side_metrics(self):
        m = measure_frame(front_pose(0.0), 'front', W, H, None)
        self.assertTrue(m['valid'])
        self.assertAlmostEqual(m['knee_inward_left'], 7 / 110, places=3)
        self.assertTrue(math.isnan(m['trunk_lean']))
        self.assertTrue(math.isnan(m['hip_angle_left']))

    def test_valgus_increases_inward(self):
        a = measure_frame(front_pose(1.0, 0), 'front', W, H, None)
        b = measure_frame(front_pose(1.0, 30), 'front', W, H, None)
        self.assertAlmostEqual(b['knee_inward_left'] - a['knee_inward_left'], 30 / 110, places=3)

    def test_hidden_knees_give_no_measurement(self):
        lm = front_pose(0.0)
        lm[25, 3] = lm[26, 3] = 0.2
        self.assertFalse(body_full(lm, 'front'))
        m = measure_frame(lm, 'front', W, H, None)
        self.assertFalse(m['valid'])
        self.assertTrue(math.isnan(m['knee_angle_left']))

    def test_front_pose_in_side_view_is_a_mismatch(self):
        self.assertTrue(measure_frame(front_pose(0.0), 'side', W, H, None)['view_mismatch'])


if __name__ == '__main__':
    unittest.main()
