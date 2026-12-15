# MoveGuard AI

Phone-camera squat movement screening for **Unscripted '26, Track 04: Catching Injuries Before They Happen**.

MoveGuard AI gives **movement observations for education only**. It is not a medical device and does not diagnose injuries or conditions.

## Start here (platform upgrade, 2026-12-15)

Seven exercises with camera counting (squat, push-up, lunge, plank, deadlift, yoga, running on the spot), four languages, spoken guidance, discomfort help, exercise library and plans, progress reports, and optional accounts with a care team.

| I want to | Read |
|---|---|
| See what is done, partly done and missing | [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) |
| Turn on accounts | [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md), [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) |
| Know what the camera can and cannot see | [docs/EXERCISE_TRACKING_MATRIX.md](docs/EXERCISE_TRACKING_MATRIX.md), [docs/MOVEMENT_ANALYSIS.md](docs/MOVEMENT_ANALYSIS.md) |
| Connect a caregiver or physiotherapist | [docs/CAREGIVER_PHYSIOTHERAPIST_GUIDE.md](docs/CAREGIVER_PHYSIOTHERAPIST_GUIDE.md) |
| Understand help and SOS | [docs/PATIENT_ASSISTANCE.md](docs/PATIENT_ASSISTANCE.md) |
| Languages, voice, accessibility | [docs/VOICE_AND_ACCESSIBILITY.md](docs/VOICE_AND_ACCESSIBILITY.md) |
| Security and privacy | [docs/SECURITY_AND_PRIVACY.md](docs/SECURITY_AND_PRIVACY.md) |
| Tests and devices | [docs/TESTING_AND_DEVICE_COMPATIBILITY.md](docs/TESTING_AND_DEVICE_COMPATIBILITY.md) |
| How the code fits together | [docs/PRODUCT_ARCHITECTURE.md](docs/PRODUCT_ARCHITECTURE.md) |

Without any setup the app works on one device, without sign-in. How to run it: see "Running the app" below.

**The sections below describe the earlier phases.** Where they name the Dashboard, Camera Assessment, Results or Assistant pages, use Home, Workout, Progress and Coach. The old addresses still work.

## Earlier phases

What works now:

- **Phase 1:** React + Vite + TypeScript app for laptop and phone screens, with Dashboard, Movement Analysis, Camera Assessment, Results and About pages, reusable components and a HealthTech theme.
- **Phase 2:** the Camera Assessment page:
  - Asks for camera permission only when you press **Start camera**.
  - Shows the live camera feed and runs **MediaPipe Pose Landmarker (lite)** on it in the browser.
  - Draws the skeleton (33 landmarks and their connections) on a canvas over the video. The video and the skeleton are mirrored together, so they stay aligned.
  - Has a **Front view / Side view** selector. The full-body check follows the view: both sides for front, the near side for side view.
  - Shows a **full body visible / partly visible / no person** status, with the reason (for example "Feet not visible").
  - Shows per-landmark **visibility scores**, which are MediaPipe's own confidence values.
  - Includes a **lighting check** (average frame brightness), tracking speed (frames per second) and camera selection.
  - Has **Start / Stop / Retry** controls and a mirror toggle.
  - Handles errors: permission denied, no camera, camera busy, camera unplugged, insecure address and model load failure.
  - Stops the camera tracks and frees the model when you stop or leave the page.
- Video is processed only in the browser. It is never uploaded or recorded. The model (`public/models/`) and the MediaPipe runtime (copied to `public/mediapipe/`) are served by the app itself, with no CDN.

- **v0.2.1 fixes:** the video frame is copied to the canvas before detection, so the skeleton never lags behind the picture; "partly visible" now names the missing joints; a "Move farther from the camera" banner appears when your head or feet leave the frame.
- **Phase 3:** squat analysis on the Camera Assessment page:
  - **Start squat session / Finish session.** The camera view is locked while a session runs.
  - **Rep counting** with phases (standing, going down, bottom, coming up), smoothing and hysteresis. A rep counts only after a full cycle; shallow movements and reps where tracking was lost are not counted.
  - **Joint angles** from 2D landmark geometry: knee angles (both, front plane, in front view; near side, true flexion, in side view), hip angle and trunk lean (side view).
  - **Front view:** knee-over-ankle alignment, inward knee movement, left/right differences and hip height.
  - **Side view:** depth, knee flexion, trunk lean, and heel lift only when the heel and toe points are clear.
  - **Live panel:** reps, phase, knee angles, session time, tracking quality and the last rep's observations.
  - **Session summary:** total reps, average angles, observed deviations, view used, measurement limitations and general exercises from a fixed library.
  - Formulas and thresholds: [docs/SQUAT_ANALYSIS.md](docs/SQUAT_ANALYSIS.md).

- **Phase 4:** public dataset pipeline (`ml/`, `docs/PHASE4_DATASET.md`).
- **Phase 5:** our own session-level squat form model (`training/`), trained on the public dataset and shown in the session summary as "Form model (experimental)".
  It gives a verdict only for front-view sessions with at least 3 reps and good tracking; otherwise it says why not. No confidence percentage is shown.
  Results and limits: [docs/MODEL_EVALUATION_REPORT.md](docs/MODEL_EVALUATION_REPORT.md), [docs/MODEL_LIMITATIONS.md](docs/MODEL_LIMITATIONS.md); how to retrain: [docs/MODEL_USAGE_GUIDE.md](docs/MODEL_USAGE_GUIDE.md).

- **After the Phase 5 review:** the model is kept as an experimental baseline only. A local rep annotation tool (`annotation/`) is ready for hand-labelling each repetition; see [docs/REP_ANNOTATION_WORKFLOW.md](docs/REP_ANNOTATION_WORKFLOW.md). No repetitions are labelled yet.

- **Phase 5B (manual calibration):** postponed, not completed. No repetition labels have been verified.
- **Phase 6A:** explainable feedback engine, curated exercise library and a new results dashboard:
  - Six categories: knee alignment, depth, trunk lean, left-right differences, heel movement (only when measurable) and tracking quality. Each is assessed only from the view that can measure it.
  - Every finding names the measurement that triggered it, its value and reference value, explains it in plain language and says how sure it is. Unreliable reps are left out; with fewer than 2 reliable reps there is no movement feedback.
  - Exercises come from a curated library with the reason for each and safety notes. They are general educational guidance and not yet reviewed by a qualified professional.
  - The results screen separates **Measured**, **Rule-based feedback** and **Experimental ML**. The last session also appears on the Results page until the browser tab is closed.
  - Docs: [docs/FEEDBACK_ENGINE.md](docs/FEEDBACK_ENGINE.md), [docs/EXERCISE_LIBRARY.md](docs/EXERCISE_LIBRARY.md), [adaption/README.md](adaption/README.md) (Adaption preparation only, no training), [reports/phase6a/PHASE6A_TEST_REPORT.md](reports/phase6a/PHASE6A_TEST_REPORT.md).

- **Assistant, emergency and history:** FastAPI backend (`backend/`), exercise assistant with a rule-based fallback, emergency contact, SOS and safety check-in, saved workout history with export, and an installable web app. See [docs/ASSISTANT_AND_EMERGENCY.md](docs/ASSISTANT_AND_EMERGENCY.md). Real SMS sending has not been tested.
- **Gemini, ElevenLabs and Adaption:** Gemini answers assistant questions, ElevenLabs reads them aloud, and the server can add matching Adaption examples to the prompt (retrieval, not fine-tuning). See [docs/THREE_TECHNOLOGY_STATUS.md](docs/THREE_TECHNOLOGY_STATUS.md).
  - The Adaption dataset is **not in this repository**: its rows have not been approved by a person. Without `data/adaption/moveguard_squat_coaching.csv` the assistant still works, with no Adaption examples.

## Running the app with the assistant and emergency features (2026-12-14)

Two terminals (Windows PowerShell):

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
$env:MOVEGUARD_SMS_PROVIDER = "mock"   # test mode: no SMS is ever sent
.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\frontend
npm run dev        # http://localhost:5173  (or npm run dev:phone for HTTPS on a phone)
```

Without the backend the app still works: the assistant answers from built-in rules and alerts fall back to a pre-filled SMS.
Copy `backend\.env.example` to `backend\.env` and fill in only the keys you use. To enable Claude, put `ANTHROPIC_API_KEY=...` in `backend\.env` (git-ignored). See `backend/README.md` and `docs/ASSISTANT_AND_EMERGENCY.md`. To use Google Gemini (preferred) and the ElevenLabs voice, see `docs/THREE_TECHNOLOGY_STATUS.md`.

## Folder structure

```
moveguard-ai/
├── README.md
├── .gitignore
├── frontend/                       React + Vite + TypeScript web app
│   ├── index.html
│   ├── package.json / package-lock.json
│   ├── vite.config.ts              dev:phone mode adds HTTPS for phones
│   ├── scripts/
│   │   ├── copy-mediapipe-wasm.mjs Copies the MediaPipe runtime into public/ (runs automatically)
│   │   └── download-pose-model.mjs Re-downloads the model if it is ever missing
│   ├── public/
│   │   ├── favicon.svg
│   │   └── models/pose_landmarker_lite.task
│   └── src/
│       ├── main.tsx, App.tsx       Entry and routes (camera page is lazy-loaded)
│       ├── config/                 App facts and navigation
│       ├── features/pose/          poseLandmarker.ts, landmarks.ts (names, full-body check),
│       │                           drawPose.ts (frame + skeleton), brightness.ts (lighting)
│       ├── features/squat/         geometry, filters, measure (per frame), repCounter,
│       │                           observations, exerciseLibrary, analyzer (session), __tests__/
│       ├── hooks/                  useCamera.ts, usePoseTracking.ts, useSquatSession.ts, useDeviceSupport.ts
│       ├── components/
│       │   ├── camera/             CameraViewport, CameraControls, TrackingStatusPanel,
│       │   │                       LandmarkVisibilityPanel, PositioningGuide
│       │   ├── squat/              SquatLivePanel, SessionSummaryCard
│       │   ├── layout/             AppLayout, Sidebar, TopBar, BottomNav, Brand
│       │   └── ui/                 Card, Button, StatCard, StatusBadge, PageHeader, ...
│       ├── pages/                  Dashboard, MovementAnalysis, CameraAssessment, Results, About
│       └── styles/                 theme, global, components, camera, squat, responsive
├── docs/SQUAT_ANALYSIS.md          Formulas, thresholds and per-view rules
├── CLAUDE.md                       Project log: phases, pending tasks, known issues
├── ml/                             Phase 4 dataset pipeline (scripts/, tests/, requirements.txt); classifier later
├── data/                           Dataset, landmarks, features, reports (not committed; see docs/PHASE4_DATASET.md)
├── tools/backup_project.py         Verified project backup (folder + ZIP)
├── backups/                        Local backups (not committed)
├── supabase/migrations/            Database tables and access rules
└── backend/                        FastAPI server: AI, voice, SMS, sign-in check
```

## Requirements

| Tool | Needed for | Version |
|------|------------|---------|
| Node.js (includes npm) | Phase 1 web app | 20.19+ or 22.12+ (install the current LTS) |
| Python | Later phases only (ML, FastAPI) | Not needed for Phase 1 |
| VS Code | Editing | Any recent version |
| Chrome or Edge | Running the app | Current version |

## Windows 11 setup (PowerShell)

Open **Windows PowerShell** (Start menu, type `PowerShell`). Unless a step says otherwise, run commands there.

### 1. Check what is installed

```powershell
node -v
npm -v
python --version
winget --version
```

- If `node -v` prints `v20.19` or higher (or `v22.12` or higher), Node.js is ready.
- If it says *not recognized*, install Node.js LTS:

  ```powershell
  winget install --id OpenJS.NodeJS.LTS -e
  ```

  Then **close PowerShell and open a new window** and run `node -v` again.
- `python --version` is only a check for later phases. If it opens the Microsoft Store or says *not recognized*, that is fine for Phase 1.

### 2. Allow npm to run in PowerShell (one time)

If `npm -v` shows *"running scripts is disabled on this system"*, run:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Answer `Y`, then run `npm -v` again.

### 3. Unzip the project

Assuming `moveguard-ai.zip` is in your Downloads folder:

```powershell
New-Item -ItemType Directory -Force -Path "$HOME\Projects"
Expand-Archive -Path "$HOME\Downloads\moveguard-ai.zip" -DestinationPath "$HOME\Projects" -Force
cd "$HOME\Projects\moveguard-ai\frontend"
```

### 4. Install dependencies

Run inside `moveguard-ai\frontend` (the folder that contains `package.json`):

```powershell
npm install
```

### 5. Start the app

Still inside `moveguard-ai\frontend`:

```powershell
npm run dev
```

Open <http://localhost:5173> in Chrome or Edge. Press `Ctrl + C` in PowerShell to stop the server.

### 6. Open in VS Code (optional)

```powershell
code "$HOME\Projects\moveguard-ai"
```

In VS Code use **Terminal > New Terminal**, then `cd frontend` before running npm commands.

## Scripts (run inside `frontend/`)

| Command | What it does |
|---------|--------------|
| `npm run dev` | Start the development server at http://localhost:5173 |
| `npm run dev:phone` | Start with HTTPS on your Wi-Fi so a phone can use its camera |
| `npm run download:model` | Re-download the pose model (only if `public/models/` is missing it) |
| `npm run build` | Type-check with TypeScript and build to `frontend/dist/` |
| `npm run preview` | Serve the built `dist/` folder at http://localhost:4173 |
| `npm run lint` | Check code with oxlint |
| `npm test` | Run all app tests, including accounts and access rules |
| `npm run test:browser` | Check the built app in the installed Chrome with a fake camera |
| `npm run test:supabase-server` | Start a local stand-in for Supabase, for tests only |

## How to verify the app (all phases)

1. `npm run build` ends with `✓ built in ...` and no errors.
2. `npm run lint` reports no warnings or errors, and `npm test` passes.
3. With `npm run dev` running, open http://localhost:5173 and click each menu item. Each page opens without a blank screen.
4. On the Dashboard, **Device readiness** shows *Ready* for Secure connection and Camera API on `localhost`.
5. Press `F12`, open **Console**: there should be no red errors.
6. Press `F12`, click the phone icon (**Toggle device toolbar**, `Ctrl + Shift + M`), and choose a phone size. The sidebar becomes a bottom tab bar.

## Updating from Phase 1 to Phase 2 (keeps node_modules)

1. In the PowerShell window running the app, press `Ctrl + C` to stop it.
2. Download the new `moveguard-ai.zip` to Downloads, then run:

```powershell
Expand-Archive -Path "$HOME\Downloads\moveguard-ai.zip" -DestinationPath "$HOME\Projects" -Force
cd "$HOME\Projects\moveguard-ai\frontend"
npm install
npm run dev
```

The zip has no `node_modules`, so this overwrites the code and keeps your installed packages. `npm install` only adds the one new package, `@vitejs/plugin-basic-ssl`.

## Testing the camera

### On your laptop

Run `npm run dev`, open http://localhost:5173/camera in Chrome or Edge, then work through the checklist below.

### On your phone (same Wi-Fi)

Phones only allow the camera on HTTPS, so use the phone mode:

```powershell
cd "$HOME\Projects\moveguard-ai\frontend"
npm run dev:phone
```

1. If Windows Firewall asks about Node.js, allow it on **Private networks**.
2. On the phone, open the `https://192.168.x.x:5173` **Network** address that the command prints.
3. The certificate is self-signed, so the browser shows a warning. On Android Chrome, tap **Advanced > Proceed**. On iPhone Safari, tap **Show Details > visit this website**.
4. Go to **Camera** and press **Start camera**.

### Checklist

| # | Test | What to do | Expected |
|---|------|-----------|----------|
| 1 | Permission granted | Start camera, click Allow | Live video, skeleton on your body, "Camera: Live", "Pose model: Ready" |
| 2 | Permission denied | Block the camera in the prompt (or site settings), press Start camera | "Camera permission was blocked" with Retry. Allow it in the address bar, then press Retry |
| 3 | Full body | Stand 2 to 3 m away, head to feet in view | Green "Full body visible" |
| 4 | Partial body | Step closer so your feet leave the frame | Amber "Body partly visible" plus a reason such as "Feet not visible" |
| 5 | Poor lighting | Turn off the room lights | Lighting changes to "Low light". Visibility scores usually drop |
| 6 | Stop and restart | Press Stop camera, then Start camera | The camera light turns off on Stop and tracking resumes on Start |
| 7 | Camera switching | On a phone or with two cameras, pick another camera in the list | The preview switches. The front camera is mirrored and the rear camera is not |
| 8 | Leave the page | While live, click Dashboard | The camera light turns off |
| 9 | Front / side view | Switch the view and turn sideways | In side view, the full-body check passes with only your near side visible |
| 10 | Move farther banner | Step close so your feet leave the frame | "Move farther from the camera" banner, and the missing joints are named |

### Squat analysis checklist (Phase 3)

| # | Test | What to do | Expected |
|---|------|-----------|----------|
| 1 | Five squats, front view | Front view, wait for "Full body visible", Start squat session, do 5 slow full squats, Finish | Reps = 5. Phase cycles Standing → Going down → Bottom → Coming up |
| 2 | No double counting | Bounce a little at the bottom of one squat | Still one rep |
| 3 | Shallow movement | Bend the knees only slightly | Not counted; "too shallow to count" goes up |
| 4 | Front-view knees | Let one knee drift inward on purpose | "Left/Right knee moved inward relative to the ankle" on that rep |
| 5 | Side view | Side view, stand side-on, 5 squats | Near-side knee angle (close to 180° standing, smaller at the bottom), hip angle and trunk lean change; far side shows "not measured" |
| 6 | Wrong view | Side view selected but face the camera | "You seem to be facing the camera" and measurements pause |
| 7 | Missing landmarks | Step out of frame mid-squat | That squat is not counted; summary lists it under "not counted" |
| 8 | Summary | Press Finish session | Overview, measured values, feedback per category with measurement and reference, exercises with reasons, experimental model result, limitations |
| 9 | Results page | Open Results after finishing | The same session is shown; Clear removes it; closing the tab removes it |

## Roadmap

- **Phase 1 (done):** project foundation and interface
- **Phase 2 (done):** live camera and MediaPipe body tracking
- **Phase 3 (done, awaiting real-camera review):** live squat analysis
- **Phase 4 (done):** dataset preparation (Mendeley squat videos, landmarks, features, splits). See `ml/README.md` and `docs/PHASE4_DATASET.md`
- **Phase 5 (done, kept as experimental baseline):** own session-level squat form model. See `docs/ML_MODEL_DOCUMENTATION.md`
- **Phase 5B (postponed):** rep-level hand annotation calibration (`annotation/`)
- **Phase 6A (done, waiting for review):** feedback engine, exercise library, results dashboard, Adaption preparation
- **Assistant, emergency features and FastAPI backend (built, waiting for review)**
- **Gemini, ElevenLabs and Adaption retrieval (built, waiting for review)**
- **Later phases (need approval):** Phase 6B Adaption training for feedback text, Phase 7
