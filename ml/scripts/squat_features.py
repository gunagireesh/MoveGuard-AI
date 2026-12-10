r"""Squat feature maths, ported from the web app (frontend/src/features/squat and features/pose).

Keep this file in step with the TypeScript code: same formulas, same thresholds,
same per-view rules, so features from the dataset match what the app measures live.
See docs/SQUAT_ANALYSIS.md and docs/PHASE4_DATASET.md.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

# MediaPipe landmark indices (same as LM in landmarks.ts)
NOSE, L_EAR, R_EAR = 0, 7, 8
L_SH, R_SH, L_HIP, R_HIP, L_KNEE, R_KNEE, L_ANK, R_ANK, L_HEEL, R_HEEL, L_TOE, R_TOE = 11, 12, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32
SIDE_IDS = {
    'left': dict(shoulder=L_SH, hip=L_HIP, knee=L_KNEE, ankle=L_ANK, heel=L_HEEL, toe=L_TOE),
    'right': dict(shoulder=R_SH, hip=R_HIP, knee=R_KNEE, ankle=R_ANK, heel=R_HEEL, toe=R_TOE),
}
KEY_LANDMARKS = [NOSE, L_SH, R_SH, L_HIP, R_HIP, L_KNEE, R_KNEE, L_ANK, R_ANK, L_HEEL, R_HEEL, L_TOE, R_TOE]

VISIBILITY_THRESHOLD = 0.5  # landmarks.ts
EDGE_MARGIN = 0.01
FRONT_MIN_SHOULDER_RATIO = 0.4  # measure.ts
SIDE_MAX_SHOULDER_RATIO = 0.5
SIGNAL_TAU_MS = 80  # analyzer.ts
BASELINE_TAU_MS = 300

# repCounter.ts REP_THRESHOLDS
REP = dict(stand_exit=0.05, descend_enter=0.08, bottom_min=0.18, bottom_speed=0.15, rise_from_peak=0.03, redip=0.04,
           min_rep_ms=600, max_rep_ms=12000, lost_grace_ms=400, smooth_tau_ms=90, reference_tau_ms=2000)


def visible(lm: np.ndarray, i: int, threshold: float = VISIBILITY_THRESHOLD) -> bool:
    """lm: (33, 4) array of x, y, z, visibility (normalised). Same rule as isVisible() in landmarks.ts."""
    x, y, _, v = lm[i]
    if np.isnan(x):
        return False
    return EDGE_MARGIN <= x <= 1 - EDGE_MARGIN and EDGE_MARGIN <= y <= 1 - EDGE_MARGIN and v >= threshold


def body_full(lm: np.ndarray, view: str) -> bool:
    """Port of checkBody(): True when everything needed for this view is visible."""
    if not any(visible(lm, i) for i in (NOSE, L_EAR, R_EAR)):
        return False
    def side_ok(s: str) -> bool:
        ids = SIDE_IDS[s]
        return all(visible(lm, ids[k]) for k in ('shoulder', 'hip', 'knee', 'ankle', 'heel'))
    ok = (side_ok('left') and side_ok('right')) if view == 'front' else (side_ok('left') or side_ok('right'))
    if not ok:
        return False
    ys = lm[:, 1]
    return float(np.nanmax(ys) - np.nanmin(ys)) >= 0.35


def angle_at(a, b, c) -> float:
    """Angle at b (degrees): arccos((BA·BC)/(|BA||BC|)). NaN for zero-length segments."""
    v1 = (a[0] - b[0], a[1] - b[1])
    v2 = (c[0] - b[0], c[1] - b[1])
    n1, n2 = math.hypot(*v1), math.hypot(*v2)
    if n1 < 1e-6 or n2 < 1e-6:
        return math.nan
    cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (n1 * n2)
    return math.degrees(math.acos(max(-1.0, min(1.0, cos))))


def inclination_from_vertical(lower, upper) -> float:
    """atan2(|dx|, lower.y - upper.y) in degrees; 0 = vertical (image y grows downwards)."""
    return math.degrees(math.atan2(abs(upper[0] - lower[0]), lower[1] - upper[1]))


def pick_near_side(lm: np.ndarray, preferred: str | None) -> str:
    score = {s: sum(float(np.nan_to_num(lm[SIDE_IDS[s][k], 3])) for k in ('shoulder', 'hip', 'knee', 'ankle')) for s in ('left', 'right')}
    if preferred and abs(score['left'] - score['right']) < 0.4:
        return preferred
    return 'left' if score['left'] >= score['right'] else 'right'


NAN = math.nan


def measure_frame(lm: np.ndarray, view: str, w: int, h: int, preferred_side: str | None) -> dict:
    """Per-frame measurements. Same per-view rules as measureFrame() in measure.ts:
    front view -> both sides (front-plane knee angles, inward knee, hip tilt);
    side view  -> near side only (knee/hip flexion, trunk lean, hip vs knee, heel);
    diagonal   -> not supported by the app: only the view-independent hip height."""
    out = dict(valid=False, view_mismatch=False, near_side=None, hip_height=NAN, leg_length=NAN, shoulder_ratio=NAN,
               knee_angle_left=NAN, knee_angle_right=NAN, hip_angle_left=NAN, hip_angle_right=NAN, trunk_lean=NAN,
               knee_inward_left=NAN, knee_inward_right=NAN, hip_tilt=NAN, hip_below_knee=NAN, heel_y=NAN, toe_y=NAN)
    if np.isnan(lm[0, 0]):
        return out
    P = lambda i: (lm[i, 0] * w, lm[i, 1] * h)  # noqa: E731  pixels, not normalised units
    dist = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])  # noqa: E731
    mid = lambda a, b: ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)  # noqa: E731

    torso = dist(mid(P(L_SH), P(R_SH)), mid(P(L_HIP), P(R_HIP)))
    if torso >= 1:
        out['shoulder_ratio'] = abs(P(L_SH)[0] - P(R_SH)[0]) / torso
    leg = lambda s: dist(P(SIDE_IDS[s]['hip']), P(SIDE_IDS[s]['knee'])) + dist(P(SIDE_IDS[s]['knee']), P(SIDE_IDS[s]['ankle']))  # noqa: E731

    if view == 'front':
        out['view_mismatch'] = bool(out['shoulder_ratio'] < FRONT_MIN_SHOULDER_RATIO) if not math.isnan(out['shoulder_ratio']) else False
        if not body_full(lm, view) or not all(visible(lm, i) for i in (L_HIP, R_HIP, L_KNEE, R_KNEE, L_ANK, R_ANK)):
            return out
        lh, rh, lk, rk, la, ra = (P(i) for i in (L_HIP, R_HIP, L_KNEE, R_KNEE, L_ANK, R_ANK))
        hip_w = dist(lh, rh)
        L = (leg('left') + leg('right')) / 2
        if hip_w < 1 or L < 1:
            return out
        m = mid(lh, rh)
        inward = lambda k, a: (abs(a[0] - m[0]) - abs(k[0] - m[0])) / hip_w  # noqa: E731
        out.update(valid=True, hip_height=(la[1] + ra[1]) / 2 - m[1], leg_length=L,
                   knee_angle_left=angle_at(lh, lk, la), knee_angle_right=angle_at(rh, rk, ra),
                   knee_inward_left=inward(lk, la), knee_inward_right=inward(rk, ra), hip_tilt=(lh[1] - rh[1]) / L)
        return out

    if view == 'side':
        out['view_mismatch'] = bool(out['shoulder_ratio'] > SIDE_MAX_SHOULDER_RATIO) if not math.isnan(out['shoulder_ratio']) else False
        s = pick_near_side(lm, preferred_side)
        out['near_side'] = s
        ids = SIDE_IDS[s]
        if not body_full(lm, view) or not all(visible(lm, ids[k]) for k in ('shoulder', 'hip', 'knee', 'ankle')):
            return out
        sh, hp, kn, an = P(ids['shoulder']), P(ids['hip']), P(ids['knee']), P(ids['ankle'])
        L = leg(s)
        if L < 1:
            return out
        out.update(valid=True, hip_height=an[1] - hp[1], leg_length=L, trunk_lean=inclination_from_vertical(hp, sh),
                   hip_below_knee=(hp[1] - kn[1]) / L)
        out[f'knee_angle_{s}'] = angle_at(hp, kn, an)
        out[f'hip_angle_{s}'] = angle_at(sh, hp, kn)
        if visible(lm, ids['heel'], 0.75) and visible(lm, ids['toe'], 0.75):
            out['heel_y'] = P(ids['heel'])[1] / L
            out['toe_y'] = P(ids['toe'])[1] / L
        return out

    # diagonal: the app has no diagonal mode. Only hip height (for rep timing) is kept, from the clearer side.
    s = pick_near_side(lm, preferred_side)
    ids = SIDE_IDS[s]
    if all(visible(lm, ids[k]) for k in ('hip', 'knee', 'ankle')):
        out.update(valid=True, near_side=s, hip_height=P(ids['ankle'])[1] - P(ids['hip'])[1], leg_length=leg(s))
    return out


class Smoother:
    """Time-based EMA, identical to filters.ts: alpha = 1 - exp(-dt / tau); None/NaN resets."""

    def __init__(self, tau_ms: float):
        self.tau = tau_ms
        self.value: float | None = None
        self.last_t: float | None = None

    def push(self, value: float, t: float) -> float:
        if value is None or not math.isfinite(value):
            self.value = None
            self.last_t = None
            return NAN
        if self.value is None or self.last_t is None:
            self.value = value
        else:
            self.value += (1 - math.exp(-max(0.0, t - self.last_t) / self.tau)) * (value - self.value)
        self.last_t = t
        return self.value


@dataclass
class RepCounter:
    """Port of RepCounter (repCounter.ts). Additionally records the time of the deepest point."""

    phase: str = 'not-ready'
    count: int = 0
    events: list = field(default_factory=list)

    def __post_init__(self):
        self.sm = Smoother(REP['smooth_tau_ms'])
        self.speed_sm = Smoother(120)
        self.reference = None
        self.last_t = None
        self.last_depth = None
        self.lost_since = None
        self.rep_start = 0.0
        self.peak = 0.0
        self.peak_t = 0.0
        self.trough = 0.0
        self.reached_bottom = False
        self.depth = NAN

    @property
    def in_rep(self) -> bool:
        return self.phase in ('descending', 'bottom', 'ascending')

    def _reset(self):
        self.phase = 'not-ready'
        self.depth = NAN
        self.reference = None
        self.last_t = None
        self.last_depth = None
        self.reached_bottom = False
        self.sm = Smoother(REP['smooth_tau_ms'])
        self.speed_sm = Smoother(120)

    def _finish(self, t: float):
        if not self.reached_bottom:
            self.events.append(dict(type='shallow', start_ms=self.rep_start, end_ms=t, peak_depth=self.peak))
        elif t - self.rep_start < REP['min_rep_ms']:
            self.events.append(dict(type='cancelled', reason='too-fast', start_ms=self.rep_start, end_ms=t))
        else:
            self.count += 1
            self.events.append(dict(type='rep', start_ms=self.rep_start, bottom_ms=self.peak_t, end_ms=t, peak_depth=self.peak, count=self.count))
        self.phase = 'standing'
        self.reached_bottom = False

    def update(self, hip_height: float, t: float) -> str:
        if hip_height is None or not math.isfinite(hip_height) or hip_height <= 0:
            if self.lost_since is None:
                self.lost_since = t
            if self.phase != 'not-ready' and t - self.lost_since > REP['lost_grace_ms']:
                if self.in_rep:
                    self.events.append(dict(type='cancelled', reason='tracking-lost', start_ms=self.rep_start, end_ms=t))
                self._reset()
            return self.phase
        self.lost_since = None
        h = self.sm.push(hip_height, t)
        if self.reference is None or self.phase == 'not-ready':
            self.reference = h
            self.phase = 'standing'
        if self.phase == 'standing':
            if h > self.reference:
                self.reference = h
            elif self.last_t is not None:
                self.reference += (1 - math.exp(-(t - self.last_t) / REP['reference_tau_ms'])) * (h - self.reference)
        depth = max(0.0, 1 - h / self.reference)
        speed = 0.0
        if self.last_t is not None and self.last_depth is not None and t > self.last_t:
            sp = self.speed_sm.push((depth - self.last_depth) / ((t - self.last_t) / 1000), t)
            speed = 0.0 if math.isnan(sp) else sp
        self.depth, self.last_depth, self.last_t = depth, depth, t

        if self.in_rep and t - self.rep_start > REP['max_rep_ms']:
            self.events.append(dict(type='cancelled', reason='too-slow', start_ms=self.rep_start, end_ms=t))
            self.phase = 'standing'
            self.reference = h
            return self.phase

        def new_peak():
            if depth > self.peak:
                self.peak, self.peak_t = depth, t

        if self.phase == 'standing':
            if depth > REP['descend_enter']:
                self.phase, self.rep_start, self.peak, self.peak_t, self.reached_bottom = 'descending', t, depth, t, False
        elif self.phase == 'descending':
            new_peak()
            if depth >= REP['bottom_min']:
                self.reached_bottom = True
            if depth < REP['stand_exit']:
                self._finish(t)
            elif self.peak - depth > REP['rise_from_peak']:
                self.phase, self.trough = 'ascending', depth
            elif self.reached_bottom and speed <= REP['bottom_speed']:
                self.phase = 'bottom'
        elif self.phase == 'bottom':
            new_peak()
            if depth < REP['stand_exit']:
                self._finish(t)
            elif self.peak - depth > REP['rise_from_peak']:
                self.phase, self.trough = 'ascending', depth
        elif self.phase == 'ascending':
            self.trough = min(self.trough, depth)
            if depth < REP['stand_exit']:
                self._finish(t)
            elif depth - self.trough > REP['redip']:
                self.phase = 'descending'
                new_peak()
        return self.phase
