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
- Phase 5 model: `ml\.venv\Scripts\python -m training.preprocess`, then `training.train`, `training.export_model`, `training.evaluate` (run from the project root). Tests: `ml\.venv\Scripts\python -m unittest discover -s training\tests -t .`. Guide: `docs/MODEL_USAGE_GUIDE.md`.
- Backups: `python tools/backup_project.py --name <name>` writes `backups/<name>/` and a verified ZIP.
- Backend (FastAPI, `backend/`, own venv `backend\.venv`): `.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`;
  tests `.venv\Scripts\python -m unittest discover -s tests -v`. Vite proxies `/api` to it. Config in `backend/.env` (git-ignored, see `.env.example`).
  For local testing use `MOVEGUARD_SMS_PROVIDER=mock` (never sends; codes appear in the server log).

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
  splits 17 / 4 / 4 participants with no overlap, 1,071 front/side reps in the annotation template. Owner approved Phase 4 (2026-12-10).
- **Git checkpoint before Phase 5:** commit 8e85518, tag `pre-phase5-checkpoint`.
- **Phase 5 (2026-12-10): own ML model, built, trained and integrated. Waiting for the owner's review. Do NOT start Phase 6 (Adaption) before approval.**
  No verified rep labels exist (0 of 1,666), so there is NO rep-level classifier. Instead a session-level good/bad model
  (logistic regression, 16 features, `training/`), trained on 58 front/side sessions (19 participants) after removing 5 pairs of
  byte-identical dataset videos (3 with opposite labels, 2 leaking across splits). Grouped CV macro-F1 0.69 ± 0.03; held-out test
  (13 sessions, 4 people) accuracy 0.62, macro-F1 0.61, FPR 0.50. Side view is near chance, so the app gives no side-view verdict.
  App: `formModel.ts` + `modelFeatures.ts` (exact port), card in the session summary, no confidence % shown.
  Docs: `docs/ML_MODEL_DOCUMENTATION.md`, `DATASET_TRAINING_REPORT.md`, `MODEL_EVALUATION_REPORT.md`, `MODEL_LIMITATIONS.md`, `MODEL_USAGE_GUIDE.md`.
  Fixed a Phase 4 bug found by the new parity test: Python rep features included the frame that completes the rep; now [start, end) like the app (04–06 re-run, counts and splits unchanged).

- **Phase 5 review (2026-12-10): owner did NOT approve the model as final.** It is kept as an experimental baseline
  (tag `phase5-session-baseline`, archive `models/baselines/session_lr_v0.1.0/` with SHA256SUMS). Do not delete or replace it until a new model is evaluated.
- **Rep annotation workflow (2026-12-10): built and tested, labelling NOT started (0 of 1,197 movements labelled).**
  `annotation/` (queue, local tool on http://127.0.0.1:8765, validation, export, agreement, calibration clips, tests).
  Guide `data/annotations/REP_ANNOTATION_GUIDE.md`; workflow, numbers and next-model split plan in `docs/REP_ANNOTATION_WORKFLOW.md`.
  No retraining until the owner approves the annotation results.
- **Calibration stage approved (2026-12-10), prepared, not yet labelled.** Batch `data/annotations/calibration/` (36 train-split movements,
  separate labels dir, server on port 8766). New: `incomplete_rep` clip choice (vs `not_a_rep`; complete shallow rep = ok + insufficient_depth),
  `annotation.progress` (progress report), `annotation.schema` (draft schema now; `--agreed` only after the annotators agree).
  The owner's team labels by hand and shares the export; no auto-labelling, no training until they authorise it.
- **Blind calibration safeguards (2026-12-10):** `annotation.server --calibration-annotator <ID>` (one ID per session, others' labels and
  disagreements hidden, saved labels locked); key no longer in the folder, written by `annotation.calibration_report --annotators A1,A2`
  only after both finish (it is in git history at 63e8dc9). Full 1,197-item pass waits for the owner's review of calibration results.
- **Integrity audit (2026-12-10), `docs/CALIBRATION_AUDIT.md`:** annotators use ONLY the workspaces in `..\moveguard-calibration\`
  (`annotation.calibration_workspaces create|verify|collect`): no .git, no key, neutral names (original video IDs contain good/bad).
  Key + alias map in `..\moveguard-adjudicator-only\`. Form: movement status first, form/faults only for complete reps. Phase 5 "16 train
  participants" = participants with an included session (manifest has 17; subject_007 failed tracking). Never rewrite git history.
- **Final cleanup (2026-12-10):** adjudicator area moved to `..\moveguard-adjudicator-only\` (separate tree; originals + previous build kept there);
  workspace list renamed `data/clips.csv`; verify = allowlist + MP4 box scan + identical-content check. Calibration NOT started: waiting for owner's go.
- **Phase 5B (manual calibration): POSTPONED, NOT COMPLETED (owner, 2026-12-10 09:23 UTC).** Servers stopped. Do not label, auto-label,
  resume calibration or start any ML training until the owner says so. Everything preserved as is:
  - A1's 2 early labels (saved before formal approval) moved unopened to `..\moveguard-adjudicator-only\excluded_labels\` (read-only, EXCLUSION_RECORD.md).
  - A2's workspace holds `labels\A2.json` (2,248 bytes, saved 09:22:30 UTC after the reset, SHA-256 DB7F82D8...5D5A9). Not opened, not counted, not
    reviewed. Its status (keep or exclude) must be decided by the owner before calibration resumes.
  - A1 workspace labels: empty. Calibration key, alias map, originals and previous build kept in the adjudicator folder (key never opened).
  - 62% session model unchanged (archive checksums 20/20 OK; production JSON identical to the baseline).
  - Status details: `docs/PROJECT_PROGRESS_REPORT.md`.
- **Phase 6A (2026-12-10): feedback engine, exercise library, results dashboard, Adaption prep. Built and tested; WAITING FOR OWNER REVIEW.**
  Checkpoint tag `pre-phase6a-checkpoint`. Rules only (`features/feedback/feedbackEngine.ts`), reads SessionSummary, never the ML model.
  Reliability gate: rep needs ≥80% usable frames and key visibility ≥0.5; <2 reliable reps = no movement feedback; consistent = ≥50% of reps and ≥2,
  else "occasional" (no exercises). Exercises: curated `EXERCISES_FOR_OBSERVATION`, max 2 per finding, 4 total; library unreviewed (never fill reviewer fields
  without a real review). Results page shows the last session from sessionStorage (tab only). Adaption: `adaption/` schema + 9 hand-written drafts,
  all `pending_human_review`; export script exports approved rows only and never uploads. Do NOT start Phase 6B (Adaption training) or Phase 7 before approval.

- **Assistant + emergency expansion (2026-12-14): built and tested in a browser with a fake camera and mock SMS; WAITING FOR OWNER REVIEW and a real-phone test.**
  Checkpoint tag `pre-feature-expansion-checkpoint`. Details: `docs/ASSISTANT_AND_EMERGENCY.md`.
  Assistant (Claude via backend, rule-based fallback, labelled answers, red-flag safety message), Safety & Settings page (contact, consents,
  SMS-code verification, practice runs, emergency history), SOS + check-in + help screen (tel:112 / tel:108, alerts only to verified numbers via
  server SMS, else a pre-filled SMS), experimental unvalidated possible-fall heuristic (opens the check-in only), history with CSV / print,
  target reps, rest timer, voice coaching, onboarding, PWA. Real Claude and real Twilio were NOT tested (no credentials).

- **Platform upgrade (2026-12-15): built and tested locally, NOT COMMITTED. The owner said: do not commit to git until they say so.**
  Checkpoint: local tag `pre-platform-upgrade-checkpoint` (5c34717) and `backups/MoveGuard_AI_Pre_Platform_Upgrade_2026-12-15/` + zip.
  For this work the owner replaced "squat only" and "approve each phase first". Status of every feature: `docs/IMPLEMENTATION_STATUS.md`; code map: `docs/PRODUCT_ARCHITECTURE.md`.
  Accounts need the owner's Supabase values (`docs/SUPABASE_SETUP.md`); only tested against the local stand-in in `frontend/test-server/`.
  Not tested: real phones, real people in the six new exercises, hosted Supabase, real SMS. Not reviewed: translations, library.
  Tests: 277 app, 50 backend, 9 browser (`npm run test:browser`); lint and build clean. Every new text key must be added to all four files in `src/i18n/`.
  Replaced screens are in `backups/superseded_2026-12-15/`. `useSquatSession`, `SquatLivePanel` and the CameraAssessment, Results, Dashboard and Assistant pages named below no longer exist.
- **Assistant JSON fix (2026-12-15, not committed):** the answer showed raw workout JSON (a fenced block the model wrote; the sanitizer kept it). Now workout data goes to Gemini as a separate internal part; a reply with code, JSON, prompt text or copied dataset text is rejected (next model, then the rules, never edited); rep counts are answered from the measurements. Tests: `backend/tests/test_assistant_output.py`, `frontend/src/features/assistant/__tests__/assistant.test.ts`.
- Never add Claude as co-author or any Claude attribution to commits or PRs (owner, 2026-12-15).

- **Exercise demonstration preview (2026-12-15): built and tested, NOT committed.** Each exercise opens a preview first
  (`/workout/<id>/preview`), with a player, written steps, and Start Workout to the existing session. Catalogue:
  `frontend/src/features/exercises/demoCatalog.ts` (`video.available` stays false until a real licensed clip is in
  `frontend/public/videos/exercises/`). **No demonstration clips have been supplied yet.** The service worker does not cache `/videos/`.
  Instructions are English only and not reviewed by a professional. Browser and phone checks were NOT run (no Chrome in the build sandbox).

- **Voice coach for camera workouts (2026-12-15): built and unit-tested, NOT committed, NOT tried with a real voice or a real person.**
  One engine, `frontend/src/features/voice/coach.ts` (priorities, cooldowns, queue of 3, interrupts, mute, stop, voice ON/OFF). It plays
  through the existing ElevenLabs player with browser-voice fallback. Camera-position guidance (`framing.ts`) and repetition praise,
  two-remaining and completion (`milestones.ts`) apply to squats. Squat detection and counting are unchanged. Controls: `components/voice/CoachBar.tsx`.
  Not done: voice selection and separate volume control; tests on iPhone and Android; a real voice check during a workout.

## Where things are

- `ml/scripts/01..07_*.py`: dataset pipeline; `ml/scripts/squat_features.py` is the Python port of the app's squat maths. Keep the two in sync (parity test: `frontend/parity/parity.test.ts`).
- `data/`: raw videos, organized copies, metadata, landmarks, features, reports, splits, annotations.
- `annotation/`: rep labelling tool and scripts. Labels: `data/annotations/labels/<annotator>.json` (+ `adjudications.json`); export `data/annotations/export/`.
- `training/`: Phase 5 (config, preprocess, features, train, evaluate, predict, export_model, tests). `models/production/` (JSON, ONNX, joblib, model card), `models/checkpoints/`, `reports/ml_evaluation/`, `reports/plots/`.
  The feature order in `training/config.py` FEATURES must match `frontend/src/features/squat/modelFeatures.ts`; `checkSpec` throws if not.

- `src/features/pose/`: model loading, landmark names, full-body check (`checkBody`), drawing.
- `src/features/squat/`: `geometry` (angles), `filters` (smoothing), `measure` (per frame, per view),
  `repCounter` (state machine), `observations` (rules and thresholds), `exerciseLibrary`, `analyzer` (session), `__tests__/`.
- `src/hooks/usePoseTracking.ts` calls `onFrame` for every processed frame; `useSquatSession.ts` feeds the analyser.
- `src/features/squat/formModel.ts`, `modelFeatures.ts`, `model/squatFormModel.json`: Phase 5 model in the app.
- `src/components/squat/`: `SquatLivePanel`, `SessionSummaryCard` (Phase 6A results dashboard), `FormModelCard`. Page: `src/pages/CameraAssessment.tsx`.
- `src/features/feedback/feedbackEngine.ts` (+ `__tests__`), `src/components/feedback/FeedbackSections.tsx`, `src/features/session/lastSession.ts`, `src/styles/feedback.css`.
- `src/features/squat/exerciseLibrary.ts`: curated library (single source). `adaption/`: Adaption schema, drafts, export script. Docs: `docs/FEEDBACK_ENGINE.md`, `docs/EXERCISE_LIBRARY.md`.

## Pending tasks

1. Owner's real-camera test of Phase 3 (README "Squat analysis checklist"), then tune thresholds from what they see.
2. **Postponed (Phase 5B):** blind calibration of 36 movements in the two workspaces (restart: `start_annotation.ps1` in each),
   then owner review; then the full pass (1,197 items, neutral-name workspaces), blind second pass (340), disagreements, export.
   Only after the owner approves the annotation results: a rep-level model. Decide first what to do with A2's pre-postponement labels.
3. A real-camera test of the Phase 6A results dashboard (Camera page summary and Results page), including the experimental model section.
3a. Phase 6A review by the owner; professional review of the exercise library; human review of the Adaption drafts. Then (only on approval) Phase 6B.
4. Phase 6B (only after approval): Adaption for feedback text (see `adaption/README.md`). Later: Phase 7, FastAPI backend (`backend/`).
5. Done 2026-12-14: session history on Results and Dashboard (localStorage, this device).
6. Owner review of the assistant and emergency features; real-phone test (camera over HTTPS, tel:/sms: links, location, SOS); configure
   `ANTHROPIC_API_KEY` and test the AI path; choose an SMS provider (DLT registration for India) before any real alerts.
7. Collect consented fall-like and floor-exercise recordings before trusting or tuning the possible-fall heuristic.

## Known issues and limitations

- Possible-fall heuristic is unvalidated (synthetic tests + one squat video only). Misses falls toward/away from the camera; floor exercises can trigger it.
- Contact data and history are in localStorage, not encrypted by the app. No user accounts: one profile per browser.
- In the fake-camera run, a side-view rep showed "Torso leaned forward ... up to 169° from vertical" (Phase 3 trunk-lean observation on a badly tracked frame; pre-existing, not changed).

- Phase 6A feedback thresholds are the Phase 3 starting values, not validated on verified rep labels. Near-threshold results vary between runs (shown as occasional/borderline).
- Exercise library and Adaption drafts are unreviewed: no professional has approved them.

- Thresholds (`REP_THRESHOLDS`, `OBSERVATION_THRESHOLDS`) are starting values, checked only on synthetic test poses. They need tuning on real squats.
- Front-view knee angles are 2D front-plane angles, not true flexion. This is labelled in the UI.
- Side view measures only the near side. Heel lift is shown only when heel and toe points are clear.
- Rep counting assumes the person starts standing and the camera stays still. Walking toward or away from the camera mid-rep can cancel that rep.
- Trunk lean assumes a level camera.
- Dataset labels are per video (good/bad). No rep-level or fault-type labels exist until manual review.
- The public dataset contains 5 pairs of byte-identical videos (3 with opposite labels). They are excluded in `training/preprocess.py`.
- Phase 5 model is weak and small-sample: test accuracy 0.62 on 13 sessions, half of the good test sessions flagged bad, side view near chance (no verdict shown). Timing features carry weight, so squat speed changes the result.
- The app's Phase 3 observation rules do not separate the dataset's good/bad labels (macro-F1 about 0.5).
- The test split was scored twice by the same protocol (before and after the rep-window fix); reported numbers are the corrected run.
- `models/checkpoints/` holds two runs from before the rep-window fix (stamps 033517Z and 033614Z); only 034213Z is current.
- `data/annotations/rep_annotations_template.csv` end_frame values are from before the rep-window fix (one frame later); end_s is unchanged.
- In this dataset, heels and ankles are often below the 0.5 visibility threshold in front view, so the app's full-body check (which requires heels) rejects many frames. Consider relaxing it after review.
- Diagonal videos are not analysed by the app; only their landmarks, rep timing and depth are kept.
- The browser smoke test used Chrome's fake camera (no person), so it checks the wiring only, not the measurements.
- **Final mobile QA and team handoff (2026-12-14):** tag `pre-handoff-qa-checkpoint`, then iOS fixes from code review (sms `&body=` on iOS,
  audio unlock for the check-in beep, 16 px camera select on phones, Apple PWA meta). Not yet re-tested on an iPhone. Owner said most
  features appear to work on iPhone; details not recorded. Handoff, Android/Capacitor plan and team tasks: `docs/TEAM_HANDOFF.md`.
  Frontend 136 tests, lint 0, build OK; backend 23 tests OK.
