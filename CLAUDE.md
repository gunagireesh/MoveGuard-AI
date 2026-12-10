# MoveGuard AI: project log for Claude

Phone or laptop camera squat movement screening (Unscripted '26, Track 04).
Main workspace: `C:\Users\HP\Projects\moveguard-ai` (web app in `frontend/`).
Original v0.2.0 zip kept at `C:\Users\HP\Downloads\moveguard-ai.zip`.

## Standing rules (from the project owner)

- Read the existing code before changing it. Work in this folder. Never recreate the app or redesign the dashboard.
- Keep every working feature. Edit existing files where possible.
- Each phase must be approved and tested with a real camera before the next one starts.
- No fake landmarks, results or stats. Unit-test fixtures are allowed but must never be imported by the app.
- Movement observations only, never diagnoses or injury probabilities.
- Squat only, one camera view at a time (front or side).
- ML: our own Python classifier, later. Adaption: only for feedback text, later.
- Never delete important files without asking.
- After every change: `npm test`, `npm run lint`, `npm run build`, fix errors, and report files created, modified and deleted.
- Keep this file up to date.

## Commands

- Inside `frontend/`: `npm run dev` (http://localhost:5173; the owner usually has it running already), `npm run dev:phone`, `npm test`, `npm run lint`, `npm run build`.
- Dataset pipeline: see `ml/README.md`. Python 3.13 venv at `ml/.venv` (`ml\.venv\Scripts\python`). Python tests: `ml\.venv\Scripts\python -m unittest discover -s ml\tests -v`.
- Backups: `python tools/backup_project.py --name <name>` writes `backups/<name>/` and a verified ZIP.

## Completed phases

- **Phase 1:** dashboard UI, 5 pages (Dashboard, Movement Analysis, Camera Assessment, Results, About). Done.
- **Phase 2 (v0.2.0):** camera, MediaPipe Pose Landmarker lite, full-body check. Real-camera test passed (2026-12-09).
- **v0.2.1 fixes (2026-12-09):** frame copied to the canvas before detection (no skeleton lag), missing joints named, "Move farther" banner.
- **Phase 3 (v0.3.0, 2026-12-09): built, waiting for the owner's real-camera review.**
  Rep counter, knee and hip angles, front and side view analysis, live panel and session summary. 31 unit tests pass.
  Formulas: `docs/SQUAT_ANALYSIS.md`.
- **Backup before Phase 4 (2026-12-09):** `backups/MoveGuard_AI_Pre_Phase4_Backup_2026-12-09/` and `.zip`, 77 files + manifest, verified.
- **Phase 4 (2026-12-09): dataset preparation, built and run. Waiting for the owner's review.** Mendeley squat videos (v3, CC BY 4.0),
  MediaPipe landmarks, features ported from the app (parity test on real landmarks passes), quality reports, participant-wise splits,
  and an annotation guide. Details: `docs/PHASE4_DATASET.md`. Data lives in `data/` (git-ignored).
  Results: 150 squat videos (25 participants, subject_025 absent; 25 good and 25 bad per view; 15 fps), all decoded and CRC-verified,
  66,703 frames, 1,666 counted reps (front 555, side 516, diagonal 595), 92 of 100 front/side videos usable,
  splits 17 / 4 / 4 participants with no overlap, 1,071 front/side reps in the annotation template.

## Where things are

- `ml/scripts/01..07_*.py`: dataset pipeline; `ml/scripts/squat_features.py` is the Python port of the app's squat maths. Keep the two in sync (parity test: `frontend/parity/parity.test.ts`).
- `data/`: raw videos, organized copies, metadata, landmarks, features, reports, splits, annotations.

- `src/features/pose/`: model loading, landmark names, full-body check (`checkBody`), drawing.
- `src/features/squat/`: `geometry` (angles), `filters` (smoothing), `measure` (per frame, per view),
  `repCounter` (state machine), `observations` (rules and thresholds), `exerciseLibrary`, `analyzer` (session), `__tests__/`.
- `src/hooks/usePoseTracking.ts` calls `onFrame` for every processed frame; `useSquatSession.ts` feeds the analyser.
- `src/components/squat/`: `SquatLivePanel`, `SessionSummaryCard`. Page: `src/pages/CameraAssessment.tsx`.

## Pending tasks

1. Owner's real-camera test of Phase 3 (README "Squat analysis checklist"), then tune thresholds from what they see.
2. Owner's review of Phase 4 results. Then manual rep annotation (`data/annotations/`).
3. Phase 5 (only after approval): own Python classifier (`ml/`). Later: FastAPI backend (`backend/`), Adaption for feedback text.
4. Later: save session summaries and show them on Results and the Dashboard (currently not stored).

## Known issues and limitations

- Thresholds (`REP_THRESHOLDS`, `OBSERVATION_THRESHOLDS`) are starting values, checked only on synthetic test poses. They need tuning on real squats.
- Front-view knee angles are 2D front-plane angles, not true flexion. This is labelled in the UI.
- Side view measures only the near side. Heel lift is shown only when heel and toe points are clear.
- Rep counting assumes the person starts standing and the camera stays still. Walking toward or away from the camera mid-rep can cancel that rep.
- Trunk lean assumes a level camera.
- Dataset labels are per video (good/bad). No rep-level or fault-type labels exist until manual review.
- In this dataset, heels and ankles are often below the 0.5 visibility threshold in front view, so the app's full-body check (which requires heels) rejects many frames. Consider relaxing it after review.
- Diagonal videos are not analysed by the app; only their landmarks, rep timing and depth are kept.
- The browser smoke test used Chrome's fake camera (no person), so it checks the wiring only, not the measurements.
