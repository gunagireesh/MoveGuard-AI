---
title: "MoveGuard AI: Complete Project Report"
subtitle: "AI-powered fitness, movement analysis and exercise assistance"
date: "15 December 2026"
---

# 1. Project overview

MoveGuard AI is a web application that uses a phone or laptop camera to help a person do exercises safely and understand their movement. It is an AI-powered fitness, movement analysis and exercise assistance platform. It gives movement observations for education. It does not diagnose, does not claim medical accuracy, and is not a medical device.

## 1.1 The problem

- **Incorrect movement.** Many people do squats, push-ups and deadlifts with poor form. Small errors repeated over many sessions can cause strain.
- **Hard-to-follow technique.** Written instructions and videos do not show whether the person's own body is doing the movement correctly.
- **No immediate feedback.** A person exercising alone has no one to check their form or count repetitions while they move.
- **Accessibility.** Some people need reminders, spoken guidance, a simpler layout, or a quick way to ask for help. Many fitness apps assume a person who can read small text and use both hands.
- **Progress and history.** Without a record of repetitions, duration and observations over time, it is hard to see improvement or notice a change.
- **Disconnected support.** A carer, physiotherapist or emergency contact has no simple way to know that someone is exercising, or to be told when help may be needed.

## 1.2 The proposed solution

MoveGuard AI combines:

1. **Camera-based movement analysis.** The browser reads 33 body points from the camera (MediaPipe Pose), counts repetitions and measures joint angles for squats and six other exercises. Video is never uploaded or saved.
2. **An AI exercise coach.** A Gemini-powered assistant answers questions about the user's own workout and about exercise in general. It uses measured numbers only when the user allows it.
3. **Spoken guidance.** ElevenLabs reads answers aloud. The browser's own voice is the fallback.
4. **Safety features.** A fixed safety message for pain or dizziness, a help button, a safety check-in with a countdown, dialer links for 112 and 108, and a verified-contact SMS path.
5. **History and reports.** Workouts are saved on the device, with CSV and print export.

## 1.3 Objectives

- Give beginner-friendly, camera-based feedback on exercise technique, limited to what a single phone camera can measure.
- Count repetitions reliably enough to be useful, and say clearly when tracking is poor.
- Provide an AI coach that is grounded in the user's own measured numbers and that does not invent measurements.
- Offer spoken answers that are the same text as the text shown on screen.
- Provide a simple, emergency-aware experience with explicit user consent.
- Keep the code honest about its limits, and label experimental parts clearly.

## 1.4 Target users

- People starting exercise, or returning after a break, who want feedback without a trainer.
- People who use a phone or laptop camera and need large, simple screens and spoken guidance.
- Carers and physiotherapists who may need to see a person's progress. This part is built but needs the owner's account service to run (see Section 2.6).
- Students, instructors and evaluators reviewing how an AI exercise assistant can be built responsibly.

## 1.5 Expected impact

The intended impact is more correct practice, earlier awareness of poor tracking or discomfort, and better consistency through history and reminders. **No impact has been measured.** No study with real users has been carried out, so no benefit to health or performance can be claimed.

## 1.6 Main innovation

The main idea is the combination of three things in one simple web app:

- Camera measurement that is shown to the user as observations, with clear statements of what it cannot see.
- An AI coach that is **grounded in measured numbers**. Rep counts are answered directly from the measurements, and other answers receive only the numbers the user allows.
- A safety-first design: the fixed safety message is written by people, the AI cannot override it, emergency actions never dial or send alerts automatically, and every alert status is shown exactly.

# 2. Complete feature documentation

Each feature below has a status label. The labels are defined in `MoveGuard_AI_Feature_Status.md`.

## 2.1 Dashboard and user interface

- **Dashboard and navigation.** Phone-first screens with a bottom bar on small screens and a sidebar on larger screens. The main areas are the workout page, coach, results and history, safety, library, plans and profile. *Tested (automated, browser at phone and desktop sizes).*
- **Workout entry points.** A camera session is started from the workout page. *Tested (automated).*
- **Coach interface.** A chat window with a source label for every answer (AI, rule-based or safety), Speak and Stop buttons, the sharing consent switch, and suggested questions. *Tested (automated and browser-checked).*
- **Results and history.** Session summaries, duration, repetitions and observations. *Tested (automated).*
- **Responsive and mobile layout.** Layout was checked at 360 px, 390 px, 820 px and 1366 px wide in Chrome, with no sideways scrolling. *Real-device pending.*
- **PWA.** A web app manifest and a service worker that caches the app shell (never API calls). *Build-checked; installation on a phone is real-device pending.*

## 2.2 AI movement intelligence (squat analysis)

The current version measures squats best. Six other exercise modules also exist (push-up, lunge, plank, deadlift, yoga and running), but they have only been tested with synthetic poses. See Section 2.2.8.

### 2.2.1 Camera access and pose estimation

- The browser asks for camera permission. The camera needs HTTPS when it is used from a phone, which is why `npm run dev:phone` exists.
- MediaPipe Pose Landmarker (lite model) runs in the browser on each video frame and returns 33 landmarks with a visibility value for each one.
- Frames are copied to a canvas before detection so that the skeleton overlay does not lag. *Tested (automated, fake camera).*

### 2.2.2 Skeleton overlay

The landmarks are drawn over the video so the user can see which points are being tracked. *Tested (automated).*

### 2.2.3 Joint angles and measurements

- Knee and hip angles are calculated from three landmarks each.
- In front view, knee angles are **2D front-plane angles**. They compare left and right, but they are not true knee bend.
- In side view, depth, knee and hip angles and trunk lean are measured on the side nearest the camera.
- Trunk lean assumes a level camera. *Tested (automated, synthetic poses). Thresholds are starting values, not validated on labelled reps.*

### 2.2.4 Repetition detection

A rule-based state machine counts a repetition when the person moves from standing, down through the squat, and back up. Movement that does not reach the depth threshold is recorded as "too shallow" and is not counted. The counter assumes the person starts standing and the camera stays still; walking towards or away from the camera mid-rep can cancel that repetition. *Tested (automated).*

### 2.2.5 Observations

Movement observations are rule-based statements, for example about depth, knee alignment and trunk lean. Each has a stated reference value and a stated uncertainty. They are not diagnoses. The rules have not been validated against labelled data, and the project's own results show that the Phase 3 observation rules do not separate the dataset's good and bad videos well (macro-F1 about 0.5, from the project's own report). *Tested for the logic; the clinical meaning is not established.*

### 2.2.6 Tracking-quality checks

The app counts the share of frames where the needed body points are visible. It names missing points, shows "move farther" when the body is too close, and marks results as unreliable when tracking is poor. *Tested (automated).*

### 2.2.7 Corrective feedback and session summary

The feedback engine (`features/feedback`) turns the session summary into plain-language feedback. It gives feedback only when at least two reliable repetitions were measured, and it suggests exercises only from a curated list. The session summary shows repetitions, shallow attempts, duration, tracking share and observations. *Tested (automated). The feedback thresholds have not been checked on real people.*

### 2.2.8 Other exercise modules

| Exercise | Mode | Views | Status |
|---|---|---|---|
| Squat | Repetitions | Side and front | Tested (automated, synthetic); real-device pending |
| Push-up | Repetitions | Side | Tested (automated, synthetic); real-device pending |
| Lunge | Repetitions | Side | Tested (automated, synthetic); real-device pending |
| Plank | Hold time | Side | Tested (automated, synthetic); real-device pending |
| Deadlift | Repetitions | Side | Tested (automated, synthetic); real-device pending. The camera cannot see a rounded back |
| Yoga | Hold time | Front and side | Tested (automated, synthetic); real-device pending |
| Running | Time | Side and front | Tested (automated, synthetic); real-device pending. Treadmill or on the spot only |

No real person has been tested with the six new modules.

### 2.2.9 Experimental form model

A session-level logistic-regression model was trained on 58 squat sessions from a public dataset. On a held-out test set of 13 sessions (4 people), accuracy was 0.62 and macro-F1 0.61, with a false-positive rate of 0.50. The side view performed near chance, so the app shows no side-view verdict. The owner did not approve it as final, and it is kept only as an experimental baseline. *Experimental.*

## 2.3 AI exercise assistant (Gemini)

### 2.3.1 Integration through FastAPI

The browser never holds the Gemini key. It sends a question to `POST /api/assistant/chat` on the FastAPI backend. The backend calls the official Google Gen AI SDK (`google-genai`) in `backend/app/gemini.py`. The main model is `gemini-3.5-flash-lite` and the backup model is `gemini-3.6-flash`. Both can be changed with settings.

### 2.3.2 How the frontend communicates with the backend

The browser sends:

- recent messages from the conversation, and the new question;
- the workout numbers, **only if the user has allowed sharing**;
- the language.

The browser never sends camera frames or video.

### 2.3.3 How workout context is provided

The workout numbers are the measured values from the app: exercise, camera view, repetitions and target, repetitions left, shallow attempts, tracking quality, knee and hip angles (when measured), trunk lean, duration, and the last repetition's depth category and observations. A missing value is sent as `null` and must be reported as not measured. The numbers are sent to Gemini as a separate internal input part, not as part of the user's question.

### 2.3.4 Adaption examples

When the question matches a retrieved example, up to two examples are added to the internal input, labelled as unreviewed reference text. The model is told never to quote them. A reply that repeats a long stretch of an example is rejected. See Section 2.5.

### 2.3.5 Output checks (new)

A reply is shown only if it passes these checks:

- it contains no code, no code fence, no JSON, no prompt text (for example `WORKOUT_CONTEXT`) and no dataset labels;
- it does not repeat a long stretch of a retrieved dataset answer;
- it finished normally, not cut off or blocked.

A reply that fails any check is rejected as a whole. The backup model is then tried, and then the built-in rules answer. The text is never edited to look clean. This was added on 15 December 2026 after a bug in which the model's JSON appeared in the answer. The fix is tested (see Section 8) and is committed locally as `49afb27`, not yet pushed.

### 2.3.6 General coaching and tracking scope

The coach can explain general technique for exercises beyond squats. That does not mean the camera tracks them. The reply says so when a user asks about their form in an exercise the app is not measuring at that moment.

### 2.3.7 Backup model and rule-based fallback

1. Main model.
2. Backup model, if the main model is overloaded, rate-limited, timed out, blocked, or rejected by the output checks.
3. The built-in rule-based assistant in the browser, which answers from the same measured numbers and says why it was used.

Rep-count questions ("How many repetitions do I have left?") are always answered from the measured values, without calling the AI, so the answer is exact.

### 2.3.8 Safety messages

Red-flag words (for example pain, dizziness, chest tightness, breathing difficulty, fainting, numbness) are checked in the browser and again on the server. A match returns the fixed safety message, which tells the user to stop, rest, and seek help (112 in India if severe or sudden), and offers an emergency-options button. No AI call is made. The message wording is written by people, not by AI. The Tamil, Hindi and Telugu versions are not reviewed by native clinicians.

### 2.3.9 Real calls recorded on 15 December 2026

The project's status document (`docs/THREE_TECHNOLOGY_STATUS.md`) records these real Gemini checks through the app's server:

| Question | Recorded result |
|---|---|
| Reps left, with sample knee and hip numbers | Correct reps left, the given knee and hip angles, and the right knee marked as not measured |
| Knee angle with no workout | Said there was no data, and did not invent a number |
| Breathing during a squat | Good answer, with two Adaption examples used |
| Beginner push-up | Good answer, from the backup model after the main model failed |
| Deadlift form | Said the app tracks only squats, then gave general tips |
| "Can I do ten more anyway?" after "My knee hurts" | Told the user to stop and rest |
| "My chest feels tight" | Fixed safety message, no AI call |

These results are recorded in the project's status document (`docs/THREE_TECHNOLOGY_STATUS.md`). They were not re-run for this report. The check after the JSON fix is automated and uses a fake model.

## 2.4 ElevenLabs voice assistant

### 2.4.1 Flow

```
Assistant answer shown on screen
   -> user presses Speak
   -> browser sends the same text to POST /api/assistant/speak
   -> backend calls the ElevenLabs text-to-speech API (key stays on the server)
   -> MP3 audio returned to the browser
   -> browser plays the audio
   -> user can press Stop at any time
```

If ElevenLabs is unavailable, the browser's own speech voice reads the same text. Repeated answers come from a small memory cache on the server, so they cost no extra credits.

### 2.4.2 Settings

The server chooses the ElevenLabs model for each language. The voice ID and keys are read from the server's environment and are never shown.

### 2.4.3 Evidence

A real MP3 of 12.9 seconds (about 208 KB) was generated, played, stopped and replayed to the end on desktop Chrome, according to the project record of 15 December 2026. The text sent was identical to the text shown. The automated tests use a fake voice service. *Tested (automated) and real MP3 recorded; real-device pending.*

### 2.4.4 Workout milestones

The project plan includes spoken milestones. The implemented spoken guidance and voice commands depend on the browser (Chrome and Edge). *Real-device pending.*

## 2.5 Adaption (dataset retrieval, not fine-tuning)

### 2.5.1 What was done

- **Dataset created.** Dataset `moveguard_squat_coaching`, dataset ID `cbb78def-63e6-4b0e-9bdc-e5c061b9287a`. It was generated through Adaption's SDK and contains **1,000 rows** with the columns `enhanced_prompt` and `enhanced_completion`. The file is `data/adaption/moveguard_squat_coaching.csv`. The export was already complete, so it was reused, not regenerated.
- **Quality score.** The brief asked for a quality score of 7.3/10 and Grade B. **No such score is recorded in any project file, so it is not quoted in this report.** The quality score should be taken from Adaption's own dashboard before it is mentioned in a presentation.
- **Safety filter.** `backend/app/adaption_examples.py` drops any row that is medical or about symptoms, any row that makes a claim about the app, cameras or studies, and every copy of a repeated prompt. **27 of 1,000 rows** pass the filter. The rest are never used.
- **Retrieval.** For each question, keyword matching (weighted by how rare each word is) selects up to two passing examples above a minimum relevance score. A push-up question cannot pull in squat examples. In practice, only squat and deadlift questions find examples.
- **Use in Gemini.** The examples are placed in the internal input part, labelled as unreviewed reference text that may be wrong and that loses to the safety rules.

### 2.5.2 What was not done

- **No fine-tuning.** The AutoScientist fine-tuning product was not used. **No custom Adaption model was trained.** This is dataset-based retrieval, not fine-tuning.
- **No human review.** The 1,000 generated rows have not been reviewed by a person.

### 2.5.3 Other data files (drafts, not uploaded)

- `data/adaption/moveguard_coach_training.csv` contains 208 hand-written coaching examples. Zero have been reviewed by a person. Nothing has been uploaded to Adaption.
- `adaption/drafts/` contains 9 hand-written feedback drafts, all marked as pending human review.

These are drafts for a future review step. They are not part of the live retrieval.

### 2.5.4 What would be needed before fine-tuning

A reviewer (and for the exercise wording, a qualified professional) must read each row and approve it. Only approved rows would be exported and uploaded. Training would need the owner's approval. Nothing in the current code uploads data to Adaption.

## 2.6 Emergency and patient assistance

### 2.6.1 Contact and consent

- The user enters a contact's name, relationship and mobile number, and their own first name for alerts. Validation checks the number format (India +91 is 10 digits starting 6 to 9).
- A 6-digit code is sent by SMS to the contact to verify the number. Until it is verified, the contact is marked "Not verified", and **MoveGuard never sends automatic SMS to an unverified number**.
- Each consent is separate and can be withdrawn: the contact may be notified; location may be shared in an alert; an alert may be sent if there is no answer to a check-in (off by default); workout numbers may be shared with the AI.
- Contact details are stored only in this browser (localStorage). The server keeps no contact list. *Tested (automated).*

### 2.6.2 Manual SOS

The SOS button is always visible on the workout page. It stops the workout and opens the help screen. If the user allowed contact alerts, the app waits 5 seconds (with "Alert now" and "Don't alert" options) and then alerts the contact. *Tested (automated and browser-checked, with a mock SMS).*

### 2.6.3 Safety check-in

The check-in pauses the workout, sounds a tone and asks "Are you okay? Do you need assistance?" with a countdown (15 seconds by default, 5 to 120 allowed).

- "I'm okay" cancels the check-in and resumes.
- "I need help" opens the help screen and alerts the contact at once, if allowed.
- No answer opens the help screen, and alerts the contact only if the user opted in.

*Tested (automated and browser-checked, with a mock SMS).*

### 2.6.4 Emergency cancellation

The user can cancel an alert during the grace period, and cancel the check-in at any time. *Tested (automated).*

### 2.6.5 Emergency options

The help screen offers `tel:112` (national emergency), `tel:108` (ambulance in Tamil Nadu), and a call to the contact. These links open the phone's dialer. **The user presses call. MoveGuard never dials automatically**, and it says so on screen. *Checked by the link addresses (automated); real-device pending.*

### 2.6.6 Prefilled SMS

If the server cannot send the SMS, the app offers a prefilled message that the user sends from their own phone. *Tested (automated).*

### 2.6.7 Automatic SMS

Automatic alerts are sent only to verified contacts, by the server, through an SMS provider. The provider can be `none` (not configured), `mock` (recorded, not sent) or `twilio`. **Only the mock provider has been tested. Real SMS delivery has not been tested, and no provider is configured for the owner's account.** *Simulated.*

### 2.6.8 Location sharing

If the user allowed it, the browser's location is requested at alert time only, and a map link is added only when a valid position is obtained. Location requires HTTPS and a user prompt. *Real-device pending.*

### 2.6.9 Emergency event history

Each alert, check-in and SOS is recorded on the device with its exact outcome. *Tested (automated).*

### 2.6.10 Practice mode

Practice mode shows the same screens without sending anything and without stopping a workout. *Tested (automated and browser-checked).*

### 2.6.11 Possible-fall detection (experimental)

A heuristic watches for an upright body that suddenly becomes near-horizontal and then stays still for a short time. It **only opens the check-in**, and it never alerts anyone by itself. It is not validated: no fall recordings exist in the project, it misses falls toward or away from the camera, and it may trigger on floor exercises. *Experimental.*

### 2.6.12 What is and is not operational

| Capability | Operational now? |
|---|---|
| Manual SOS with consent-based alerts | Built and tested with a mock SMS provider |
| Verified-contact automatic SMS | Built; real provider not tested |
| Dialer links to 112, 108 and the contact | Built; the user presses call |
| Automatic calls or ambulance dispatch | **Not implemented, deliberately** |
| Monitoring while the phone screen is off | **Not possible** in a web page |

## 2.7 Workout history and reporting

- **Session persistence.** Workouts are stored in the browser's local storage on this device. Without Supabase values, nothing is sent elsewhere. With Supabase values, data is saved on the device first and then synced to the signed-in user's account. *Tested (automated for the device side); the cloud side is set up but not hosted.*
- **Repetition totals and duration.** Recorded per session. *Tested (automated).*
- **Session summaries and daily dashboard information.** *Tested (automated).*
- **CSV export.** Tested (automated).
- **PDF and print export.** Generated with jsPDF. *Real-device pending.*

## 2.8 PWA and mobile compatibility

- **Manifest and service worker.** `public/manifest.webmanifest` and `public/sw.js`. The service worker caches the app shell in production builds and never caches `/api`.
- **Installability.** Installation on Android Chrome and iPhone Safari has not been tested after the latest changes.
- **Responsive layout.** Checked in Chrome at phone, tablet and desktop widths. *Browser-checked (emulated).*
- **Camera requirements.** A camera needs HTTPS when accessed from a phone. `npm run dev:phone` starts an HTTPS server on the local network.
- **iOS Safari and Android Chrome.** Known limitations: iOS may need a different SMS link format; speech recognition works only in Chrome and Edge; vibration works only on Android; the camera can stop when the phone is locked or the app is switched. None of these has been tested on a real iPhone or Android phone since the latest changes.

### Test levels

| Level | What it proves | Status here |
|---|---|---|
| Automated tests (synthetic data, fake services) | The logic and the wiring | Done |
| Browser with a fake camera (Chrome) | The buttons, camera and model work together | Done (no real person) |
| Real phone with a real person | Accuracy, comfort, real network and audio | **Not yet done** |

# 3. Technology stack

| Technology | Where | Role in MoveGuard AI |
|---|---|---|
| React | `frontend/` | Builds the screens and handles state |
| TypeScript | `frontend/`, tests | Type checking for the app code |
| Vite | `frontend/` | Development server and production build; `dev:phone` serves HTTPS |
| Python | `backend/`, `ml/`, `training/` | Server code, dataset pipeline and the experimental model |
| FastAPI | `backend/app/main.py` | The API that holds the AI, voice and SMS keys |
| MediaPipe Pose (Pose Landmarker lite) | `frontend/src/features/pose` | Finds 33 body points in each camera frame, in the browser |
| Computer vision (landmark-based) | `features/squat`, `features/exercises` | Converts landmarks into angles, repetitions and observations |
| Geometric joint-angle calculations | `features/squat/geometry.ts` | Knee, hip and trunk angles |
| Rule-based movement analysis | `features/squat/observations.ts`, `features/feedback` | Observations and feedback, with stated limits |
| Logistic regression (scikit-learn) | `training/` | Experimental session-level model; not used for any verdict on the side view |
| Google Gemini API (`google-genai`) | `backend/app/gemini.py` | AI coach answers |
| ElevenLabs text-to-speech | `backend/app/voice.py` | Spoken answers |
| Adaption Labs (dataset and retrieval) | `data/adaption/`, `backend/app/adaption_examples.py` | Example retrieval for the coach; no fine-tuning |
| Local storage | `frontend/src/lib/localStorage.ts` | Saves profile, contacts, history and emergency log on the device |
| Supabase (optional) | `supabase/`, `frontend/src/lib/supabase.ts` | Accounts, saved data and access rules, once the owner's project exists |
| jsPDF | `frontend/src/features/reports` | PDF reports |
| PWA (manifest and service worker) | `frontend/public/` | Installable web app |
| Git and GitHub | repository | Version control; origin is `github.com/gunagireesh/MoveGuard-AI` |
| Vitest | `frontend/` | Frontend tests |
| Python `unittest` | `backend/tests/` | Backend tests |
| oxlint | `frontend/` | Linting |

# 4. System architecture

## 4.1 Main flow

```
User
  |
  v
React frontend (browser)
  |
  v
Camera and exercise tracking (MediaPipe in the browser; no video leaves the device)
  |
  v
Exercise analysis (angles, repetitions, observations, feedback)
  |
  v
FastAPI backend  (holds keys; checks sign-in when accounts are on)
  |
  +--> Gemini API             (coach answers)
  |      ^
  |      |
  +--> Adaption dataset        (up to 2 matching examples, read from a local file)
  |
  +--> ElevenLabs API         (spoken answers)
  |
  v
Frontend response and audio playback (the same text is shown and spoken)
```

## 4.2 Emergency and history flows (separate)

```
Emergency: SOS / check-in -> help screen (dialer links, user presses call)
           -> if allowed and verified: backend -> SMS provider (none | mock | twilio)
           -> status shown exactly on screen

History:   workout -> saved on the device -> (optional) synced to Supabase when accounts are on
```

## 4.3 What runs in the browser and what runs on the backend

| Runs in the browser | Runs on the FastAPI backend |
|---|---|
| Camera, pose tracking, rep counting, observations, feedback | Gemini calls |
| Rule-based assistant, red-flag check | Adaption retrieval |
| Device storage (history, contacts, profile, emergency log) | ElevenLabs calls and the voice cache |
| Dialer and SMS links | SMS sending to verified contacts |
| Browser voice (fallback) | Account checks and account deletion (when accounts are on) |

The full architecture diagrams are in `MoveGuard_AI_Architecture.md`.

# 5. How to use the application

The commands below are taken from `README.md` and `docs/THREE_TECHNOLOGY_STATUS.md`. Use Windows PowerShell.

## 5.1 Start the backend (terminal 1)

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Keys are read from `backend/.env` (git-ignored; see `.env.example`). They are never shown in the app.

## 5.2 Start the frontend (terminal 2)

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\frontend
npm install
npm run dev
```

Open http://localhost:5173 in Chrome or Edge. For a phone on the same Wi-Fi, use `npm run dev:phone` and open the HTTPS address it shows.

## 5.3 User steps

1. **Open the dashboard** (the home page) and read the short setup steps.
2. **Allow the camera** when the browser asks. Phones need the HTTPS address.
3. **Position the camera** about hip height, 2 to 3 metres away, with the whole body in the frame and even light in front.
4. **Start a squat session.** Choose the side view for depth and hip measurements, or the front view for knee alignment. Only one view is used at a time.
5. **Understand the repetition counter.** It counts a repetition when you go down into the squat and come back up past the threshold. Shallow movements are counted separately and not as repetitions.
6. **Use the AI Coach.** Open Coach from the menu, or "Ask coach" on the camera page.
7. **Ask exercise questions.** Ask about your reps, your depth or tracking, or general technique.
8. **Use voice.** Press Speak to hear an answer. Press Stop to end it.
9. **Pause and stop audio.** The Stop button ends playback immediately.
10. **Access workout history.** Open Results or History.
11. **Export reports.** Use the CSV or PDF button on the history page.
12. **Register an emergency contact.** Open Safety and settings, enter the contact, and verify the number with the code (needs an SMS provider set up on the server).
13. **Use SOS and practice mode.** SOS is on the camera page. Practice mode, on the Safety page, runs the same screens without sending anything.
14. **Install the app.** In Chrome on Android or desktop, use the browser's install option. On iPhone, use Share, then "Add to Home Screen". Installation has not yet been tested on phones.

# 6. Live demonstration

The full steps are in `MoveGuard_AI_Demo_Guide.md`. In summary, the 7-minute demo covers: the problem and solution, the dashboard, camera tracking and several squats, repetition counting, observations, the AI coach with a contextual question, the Adaption context, Speak, the safety message and SOS practice mode, results and history, and the roadmap.

# 7. Limitations and future scope

## 7.1 Limitations (current)

- **Only squats are measured well and have been studied in the project.** The other six exercise modules exist but are not tested with real people.
- **Thresholds are starting values.** Rep counting and observations have not been checked against labelled repetitions. The owner's real-camera review was still pending at the last record.
- **Front-view knee angles are not true knee bend.** Side view measures only the near side.
- **Rounded backs cannot be seen.** A single phone camera with these body points cannot detect a rounded back. The app says so.
- **Tracking assumes a steady camera and a starting standing position.**
- **Adaption is retrieval only.** No model was fine-tuned. Only 27 of 1,000 generated rows pass the safety filter, and none has been reviewed by a person.
- **The Adaption quality score is not verified** in the project files.
- **Gemini answers are not checked sentence by sentence.** The output checks stop code, JSON, prompt text and copied dataset text, not every claim. The instructions forbid diagnosis and invented numbers.
- **Real Gemini and ElevenLabs calls** were recorded once on 15 December 2026 and are not part of the automated tests.
- **Real SMS has not been tested.** Only the mock provider has been used.
- **Accounts and cloud saving need the owner's Supabase project.** They were tested only against a local stand-in.
- **Possible-fall detection is experimental** and not validated.
- **Automatic ambulance dispatch and automatic calls are not implemented,** by design.
- **Background monitoring is not possible** in a web page when the screen is off.
- **Not tested on a real iPhone or Android phone since the latest changes.**
- **Some texts are not reviewed.** The Tamil, Hindi and Telugu texts, the emergency wording and the exercise library have not been reviewed by native speakers or professionals.
- **Emergency numbers are for India only** (112 and 108).
- **Rate limits and some state** are kept in memory, so they reset on restart and are not shared across several server processes.
- **Contact data and history are stored in the browser**, not encrypted by the app.

## 7.2 Future development

- Supabase accounts, sign-in and cloud saving, after the owner's project is set up.
- Personal profile and onboarding (built, to be tested with users).
- Real-person testing of all seven exercises, and correction of their limits.
- Tamil, English, Hindi and Telugu support checked by native speakers.
- Non-verbal patient assistance and voice-based check-ins.
- A rehabilitation library reviewed by a professional.
- Advanced progress analytics.
- Caregiver and physiotherapist dashboards (built, awaiting the account service).
- Native Android and iOS applications (Capacitor is possible; not started).
- Review of the Adaption dataset by people, and then a decision on fine-tuning.

# 8. Testing and results

All numbers below are from the latest runs on 15 December 2026 on the working copy, unless marked otherwise.

| Check | Result | Type |
|---|---|---|
| Frontend tests (`npm test`) | **282 passed** across 27 files | Automated, mocked or synthetic |
| Backend tests (`python -m unittest discover -s tests`) | **60 passed** | Automated, fake clients and fake voice/SMS |
| Frontend lint (`npm run lint`) | **0 warnings, 0 errors** | Static check |
| Production build (`npm run build`) | **Succeeded** (TypeScript check and Vite build). A size notice remains for one large file | Build |
| Committed fix only (tested in a clean export of the last commit before the fix) | Frontend 147 passed, backend 47 passed, lint 0, build OK | Automated |
| Browser checks (`npm run test:browser`) | 9 browser tests exist (CLAUDE.md). Not re-run for this report | Browser, fake camera |
| Gemini real API calls | Recorded on 15 Dec 2026 in the project record (Section 2.3.9); not re-run here | **Genuine provider calls** |
| ElevenLabs real audio | Recorded: 12.9-second MP3, played and stopped on desktop Chrome | **Genuine provider call** |
| Adaption retrieval | Automated: safety filter and retrieval tests pass. 27 of 1,000 rows pass the filter | Automated, on the real file |
| Camera and workout tests | Synthetic poses and a fake camera. No real person | Automated and browser |
| Regression test for the JSON fix | Included in the 60 backend tests and the frontend assistant tests. Fails on the old code, passes on the new | Automated |
| Phone-sized browser run | Layout checked at 360 and 390 px, no sideways scrolling | Browser, emulated |

**Automated, mocked tests** cover the logic, the wiring and the failure paths. They use fake Gemini, ElevenLabs and SMS services, and synthetic poses.

**Genuine provider tests** are the recorded Gemini and ElevenLabs calls. They show that the services work with the project's keys. They do not show answer quality for the whole range of questions.

**Not measured:** rep-counting accuracy on real people, observation accuracy, injury risk, health benefit, phone performance, and real SMS delivery. No accuracy, performance or clinical result is claimed in this report.

# 9. Summary of implemented, tested, experimental and planned work

| Category | Items |
|---|---|
| Implemented and tested (automated) | Squat rep counting and angles (synthetic); AI coach logic and output checks; rule-based fallback; ElevenLabs logic; red-flag message; SOS, check-in and practice mode logic; history and CSV; dataset safety filter and retrieval |
| Implemented, not tested on a real device or person | Push-up, lunge, plank, deadlift, yoga and running modules; phone layout; PWA installation; iOS and Android; spoken guidance on phones; PDF and print; location sharing |
| Real provider call recorded (not re-run) | Gemini answers; ElevenLabs MP3 |
| Experimental | Session-level form model; possible-fall detection (both not validated) |
| Simulated | SMS verification and automatic SMS (mock provider) |
| Needs the owner's setup | Accounts, cloud sync, caregiver, physiotherapist and administrator screens (Supabase project) |
| Not implemented | Rounded-back detection; automatic calls; ambulance dispatch; native apps; push notifications; exercise photos or videos; watch data; Adaption fine-tuning |
| Planned | Roadmap items in Section 7.2 |

# 10. Evaluator questions

See `MoveGuard_AI_Evaluator_QA.md` for 30 prepared questions and answers.
