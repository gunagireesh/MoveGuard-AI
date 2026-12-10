# Squat analysis: formulas and rules (Phase 3)

All values come from live MediaPipe Pose Landmarker landmarks. Nothing is simulated.
Code: `frontend/src/features/squat/`. Thresholds live in one place each:
`REP_THRESHOLDS` (repCounter.ts) and `OBSERVATION_THRESHOLDS` (observations.ts).

## Coordinates

MediaPipe returns normalised x, y (0–1). Every point is converted to pixels first
(`x·width`, `y·height`), because width and height differ and angles in normalised
units would be distorted. Image y grows downwards. Left/right mean the person's own sides.

## Joint angles (geometry.ts)

Angle at vertex B between B→A and B→C:

    θ = arccos( (BA · BC) / (|BA| · |BC|) )

| Measure | Points | Meaning |
|---|---|---|
| Knee angle | hip, knee, ankle | 180° = straight leg, smaller = more bent |
| Hip angle | shoulder, hip, knee | 180° = upright, smaller = more folded |
| Trunk lean | hip → shoulder vs vertical: `atan2(|Δx|, −Δy)` | 0° = upright (assumes a level camera) |

Signals are smoothed with time-based exponential smoothing
(`α = 1 − e^(−Δt/τ)`, τ = 80 ms), and a gap in tracking resets the filter.

## What each view measures

| Measure | Front view | Side view |
|---|---|---|
| Rep count and phase | Yes | Yes |
| Knee angle | Both knees, **2D front-plane angle** (not true flexion: the thigh points at the camera) | Near side only, true flexion in the sagittal plane |
| Hip angle, trunk lean, depth vs knee | Not measured | Near side |
| Heel lift | Not measured | Near side, only if heel and toe visibility ≥ 0.75 in ≥ 70% of the rep |
| Knee over ankle, left/right symmetry, hip height | Yes | Not measured |

A frame is used only if the full-body check passes for the selected view and the
needed joints have visibility ≥ 0.5 inside the frame. If the person faces the wrong
way for more than 1 s (shoulder width / torso length < 0.4 in front view, or > 0.5
in side view), analysis pauses and the app says so.

## Rep counting (repCounter.ts)

Signal, the same in both views:

    hipHeight = ankle.y − hip.y      (pixels; mean of both sides in front view, near side in side view)
    descent   = 1 − hipHeight / standingHipHeight

`standingHipHeight` is learned while standing (jumps up immediately, drifts down
with τ = 2 s) and is frozen during a rep. Phases with hysteresis:

| From | To | When |
|---|---|---|
| standing | descending | descent > 0.08 |
| descending | bottom | descent ≥ 0.18 and descent speed ≤ 0.15 /s |
| descending or bottom | ascending | descent drops 0.03 below the deepest point |
| ascending | descending | descent rises 0.04 above the lowest point while rising (same rep) |
| any rep phase | standing | descent < 0.05 |

One rep is counted only on the return to standing, only if the bottom (≥ 0.18) was
reached and the rep took at least 0.6 s. Shallower movements are reported as "too
shallow". If tracking is lost for more than 0.4 s, or a rep takes over 12 s, the rep
is cancelled rather than guessed.

## Observations (observations.ts)

Per rep, compared with the standing posture just before the rep:

| Observation | View | Rule |
|---|---|---|
| Knee moved inward relative to the ankle | Front | inward = (|ankle.x − mid.x| − |knee.x − mid.x|) / hipWidth; change vs standing ≥ 0.15 |
| Knees moved differently | Front | left vs right inward change differs by ≥ 0.12 hip widths |
| Knee angles differed at the bottom | Front | front-plane angles differ by ≥ 12° |
| Hips uneven | Front | change in (left hip y − right hip y)/leg length ≥ 0.05 |
| Partial depth | Side | hip joint stayed above knee joint and smallest knee angle > 100° |
| Torso leaned forward noticeably | Side | trunk lean > 45° |
| Heel appeared to lift | Side | heel rose ≥ 0.03 leg lengths while toes moved < 0.015 |

Depth category (side): hip y ≥ knee y → "at or below knee height"; else knee angle
≤ 100° → "near parallel"; else "above parallel". The MediaPipe hip point is the hip
joint, not the hip crease, so this is an approximation.

These are movement observations for education. They are not diagnoses and do not
estimate injury risk. Thresholds are starting values to tune with real recordings.
