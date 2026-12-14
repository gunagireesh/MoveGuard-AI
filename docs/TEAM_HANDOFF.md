# MoveGuard AI: team handoff (2026-12-14)

Repository: `C:\Users\HP\Projects\MoveGuard-AI`, branch `main`. Nothing has been pushed.
Checkpoints (git tags): `pre-feature-expansion-checkpoint` (before the assistant/emergency work) and
`pre-handoff-qa-checkpoint` (feature expansion done, before this QA pass). Never rewrite git history.

MoveGuard AI is a phone or laptop camera **squat movement screening** app for education. It gives movement
observations, never diagnoses or injury probabilities. It is not a medical device.

**Status labels used in this document**

- **Operational**: works in the app today with no external service and has been exercised.
- **Simulated**: the code path runs against a mock or test mode; nothing real happens (no SMS is sent).
- **Experimental**: works as code but is unvalidated; must not be presented as a reliable feature.
- **Needs credentials**: coded, but untested until an API key or provider account is configured.

---

## 1. Current architecture

```
Phone / laptop browser (React 19 + Vite + TypeScript, frontend/)
 ├─ Camera (getUserMedia) → MediaPipe Pose Landmarker lite (on device, WASM, files served locally)
 ├─ Squat analysis: rep counter, knee/hip angles, front or side view, session summary
 ├─ Feedback engine (Phase 6A) + experimental session model (Phase 5, logistic regression ported to TS)
 ├─ Assistant: rule-based answers on device; AI answers via backend
 ├─ Emergency: SOS, safety check-in, help screen, tel:/sms: links, experimental possible-fall rule
 ├─ Profile, consents, history: browser localStorage (not encrypted, one profile per browser)
 └─ PWA: manifest + service worker (production build only, never caches /api)
        │  relative /api/* calls (Vite proxies to :8000 in dev)
        ▼
FastAPI backend (backend/, Python, own venv)
 ├─ /api/health                     what is configured (AI, SMS)
 ├─ /api/assistant/chat             Claude API proxy (key stays on the server)
 ├─ /api/contacts/verify/start|check  6-digit SMS code, HMAC-signed "verified" token
 └─ /api/emergency/notify           alert SMS to verified numbers only, fixed text, rate-limited
        SMS providers: none | mock (never sends) | twilio
```

Other folders: `ml/` (Phase 4 dataset pipeline), `training/` (Phase 5 model), `annotation/` (rep labelling
tool, calibration postponed), `models/baselines/` (archived baseline), `docs/` (all reports), `backups/`.
Video never leaves the device. The AI receives only the question and workout numbers, and only with consent.

## 2. Features completed

| Feature | Status | Notes |
|---|---|---|
| Camera + pose tracking, full-body check, "move farther" banner | Operational | Real-camera tested on laptop (Phase 2) |
| Squat rep counter, angles, front/side views, session summary | Operational | Formulas in `docs/SQUAT_ANALYSIS.md` |
| Explainable feedback + exercise library (Phase 6A) | Operational | Fixed texts; still need a professional review |
| Session-level form model (Phase 5) | **Experimental** | 0.62 accuracy on 13 test sessions; side view gives no verdict; not approved as final |
| Exercise assistant, rule-based mode | Operational | Works offline / without a key |
| Exercise assistant, AI mode | **Needs credentials** | Coded and unit-tested with a fake client; never called the real API |
| Symptom safety screen (pain, dizziness, chest pain…) | Operational | Fixed message, never calls the AI, never diagnoses |
| Emergency contact, consents, "delete all my data" | Operational | Stored in localStorage |
| Contact verification by SMS code | **Simulated** (mock) | Real codes need an SMS provider |
| SOS button, 5 s grace, help screen, action log | Operational | |
| Safety check-in, adjustable countdown (15 s default), "I'm okay" / "I need help" | Operational | |
| Tap-to-call 112 / 108 / contact | Operational as `tel:` links | Opens the dialer; the user places the call. No auto-dial, no ambulance dispatch |
| Pre-filled SMS to the contact | Operational as `sms:` link | The user must press Send |
| Automatic alert SMS to the contact | **Simulated** (mock) | Twilio code exists, never sent a real message |
| Location in the alert | Operational in code, with consent | Permission prompt flow not formally tested |
| Possible-fall detection | **Experimental** | Unvalidated heuristic; only opens the check-in |
| Target reps, depth target, rest timer, voice rep count | Operational | |
| History (30 sessions), CSV export, print / save as PDF | Operational | |
| Onboarding, mobile layout, bottom tab bar | Operational | |
| PWA install | Operational (Chrome reported installable) | iPhone "Add to Home Screen" not yet recorded |

**Not implemented and must not be claimed:** real SMS delivery, automatic emergency calls, ambulance
dispatch, validated fall detection, background monitoring with the screen off, user accounts.

## 3. Features requiring API credentials

All secrets go in `backend\.env` (git-ignored; template `backend\.env.example`). Never in the frontend, never committed.

| Feature | Needs | Without it |
|---|---|---|
| AI assistant | `ANTHROPIC_API_KEY` (optional `MOVEGUARD_AI_MODEL`, `MOVEGUARD_AI_EFFORT`) | Rule-based answers, labelled as such |
| Contact verification + automatic alert SMS | `MOVEGUARD_SMS_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` or `TWILIO_MESSAGING_SERVICE_SID` | Contact stays "Not verified"; alerts fall back to a pre-filled SMS |
| SMS to Indian numbers | DLT registration (entity + templates) with the provider; a local provider such as MSG91 needs an adapter in `backend/app/sms.py` | Same as above |
| Stable verification tokens across machines | `MOVEGUARD_SERVER_SECRET` | A random secret is generated in `backend/data/server_secret` |

## 4. Real-phone testing results and limitations

### What was tested on a real phone

- **iPhone (owner, 2026-12-14):** the owner reported that most features appear to work. **Which features
  were checked and what failed has not been recorded yet.** Fill in the table below after the next run;
  do not mark anything as passed that was not actually tried.
- **Android phone:** not tested yet.

| Check (iPhone Safari / installed PWA) | Result |
|---|---|
| Camera permission prompt and preview | _to record_ |
| Front and side squat tracking, rep count | _to record_ |
| Portrait and landscape rotation | _to record_ |
| Assistant drawer open/close during a workout, keyboard | _to record_ |
| SOS countdown and "Don't alert" | _to record_ |
| Check-in countdown, "I'm okay", no answer | _to record_ |
| Check-in beep | _re-test after fix 2 below_ |
| Tap-to-call 112/108 opens the dialer (do not place the call) | _to record_ |
| Pre-filled SMS opens Messages with the text in the body | _re-test after fix 1 below_ |
| Location prompt at alert time | _to record_ |
| Add to Home Screen, standalone launch | _to record_ |

### iOS fixes made in this QA pass (commit after tag `pre-handoff-qa-checkpoint`; found by code review, not yet re-tested on an iPhone)

1. **SMS link format.** iOS Messages expects `sms:<number>&body=…`; with `?body=` it can put the text in the
   To field. The link now uses `&body=` on iPhone/iPad and `?body=` elsewhere (`emergencyMessage.ts`, tests added).
2. **Check-in beep.** iOS Safari keeps Web Audio suspended unless it is resumed during a tap, so a check-in
   started by a timer or by the fall rule could be silent. One shared audio context is now unlocked on the
   user's first tap (`EmergencyProvider.tsx`).
3. **Camera selector zoom.** The camera drop-down used 14 px text, which makes iOS Safari zoom the page on
   focus. It is 16 px on phones now (`camera.css`).
4. **Home Screen metadata.** Added `apple-mobile-web-app-capable` and `apple-mobile-web-app-title` (`index.html`).

### iOS limitations (platform, not bugs we can fix in a web app)

- Camera needs HTTPS (`npm run dev:phone` uses a self-signed certificate; Safari shows a warning first).
- An installed PWA may ask for camera permission again on each launch. Locking the screen or switching apps
  stops the camera; the user must press Retry.
- **No vibration** on iPhone (`navigator.vibrate` does not exist); the check-in relies on the screen and beep.
  The beep is silent when the ring/silent switch is on silent.
- Speech recognition in Safari is limited and may route audio to Apple; voice input can be unavailable.
- Data saved in Safari and data saved in the installed Home Screen app are **separate**: an emergency contact
  set up in Safari does not appear in the installed app. Set it up inside the app you will use.
- No background running: nothing is monitored when the app is closed or the screen is off.
- `tel:` shows a confirmation sheet before dialing; `sms:` always needs the user to press Send.
- The screen can auto-lock mid-workout (no wake lock is requested); tell testers to raise auto-lock time.

### General limitations

- Fall rule: no fall data exists; tested only on synthetic poses and one dataset video. It can miss falls
  toward/away from the camera and slow collapses, and floor exercises can trigger it.
- A badly tracked frame can produce an implausible trunk-lean value (pre-existing Phase 3 issue).

## 5. Android development plan (Capacitor)

**Why Capacitor:** the app is a standard Vite build that uses relative paths and ships MediaPipe WASM and the
pose model locally, so it can be wrapped as-is. Recommended: Chrome/PWA on Android first (zero code), then
Capacitor only if a Play Store app is required.

**Before starting:** create a checkpoint (`git tag pre-capacitor-checkpoint`) and do the work on a branch
(`git switch -c android-capacitor`). Do not change the web app's behaviour in the same commits.

### Dependencies

- Android Studio (current stable) with Android SDK + JDK 21, a physical Android phone with USB debugging.
- npm: `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` (latest major; check the Capacitor docs for its minimum Node/Android Studio).
- Optional plugins, only when needed: `@capacitor/geolocation` (more reliable than the WebView API),
  `@capacitor/app` (back button, resume), `@capacitor/haptics`, `@capacitor/splash-screen`.
  Keep `getUserMedia` for the camera: the camera *plugin* takes photos, not a live stream.

### Code changes needed

1. **API base URL.** `src/lib/api.ts` calls relative `/api/...`, which works only behind the Vite proxy.
   Add `VITE_API_BASE_URL` and prefix calls with it in the Android build.
2. **Backend reachable over HTTPS** from the phone (deployed server or a tunnel) and **CORS** enabled in
   `backend/app/main.py` for the Capacitor origin (`https://localhost` on Android by default).
   Add API authentication before exposing it publicly (see section 6).
3. **Service worker:** skip registration inside Capacitor (assets are already local).
4. **tel:/sms: links:** check they open the dialer / Messages from the WebView; if not, open them with
   `@capacitor/app-launcher` or an intent.

### Android permissions (`android/app/src/main/AndroidManifest.xml`)

| Permission | Why | Notes |
|---|---|---|
| `INTERNET` | backend calls | added by default |
| `CAMERA` + `<uses-feature android:name="android.hardware.camera" android:required="false"/>` | live pose tracking | runtime prompt; the WebView must also grant the page's request (Capacitor's bridge handles WebView permission requests, verify on device) |
| `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION` | location in the alert, with consent | runtime prompt; only at alert time |
| `RECORD_AUDIO` | only if voice input is kept | otherwise do not declare |
| `VIBRATE` | check-in / rest timer | normal permission |

**Do not declare** `SEND_SMS`, `CALL_PHONE`, `READ_CALL_LOG` or background location.

### Emergency calling limitations

- Keep `tel:` / `ACTION_DIAL`: opens the dialer with the number filled in; the user presses Call. No permission needed.
- `ACTION_CALL` (auto-dial) needs `CALL_PHONE`, and Android always routes emergency numbers such as 112 to
  the dialer for confirmation anyway. **No automatic emergency calling and no ambulance dispatch.**

### SMS limitations and Play Store restrictions

- Google Play allows `SEND_SMS` only for apps registered as the device's **default SMS (or Assistant) handler**.
  MoveGuard is not one, so a Play Store build must not send SMS from the phone.
- Keep the current design: **server-side SMS** (Twilio or an Indian provider with DLT templates) to verified
  contacts, plus the `sms:` / `ACTION_SENDTO` fallback where the user presses Send.
- Play Console will also require a privacy policy, Data safety form (camera processed on device, contact
  number stored on device, location shared only in alerts with consent) and health-app declarations.

### Build and testing steps

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\frontend
git tag pre-capacitor-checkpoint
git switch -c android-capacitor
npm install @capacitor/core @capacitor/android
npm install -D @capacitor/cli
npx cap init "MoveGuard AI" com.moveguard.app --web-dir dist
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Then in Android Studio: add the permissions above, run on a USB-connected phone, and test: camera prompt and
denial, front/side tracking, portrait/landscape, assistant drawer with the keyboard, SOS and check-in
countdowns, "I'm okay", dialer (do not place the call), pre-filled SMS to a team member's phone only,
location prompt, back button during an emergency screen, app sent to background mid-workout.
After every web change: `npm run build` then `npx cap sync android`.

## 6. Backend and security improvements

1. **API authentication** (per-install token or user accounts) before any public deployment; today anyone who
   can reach the server can call it.
2. **HTTPS deployment** of the backend; restrict CORS to the app's origins.
3. **Shared rate limiting / code storage** (Redis or a database): limits and pending codes are in-memory per
   process and reset on restart.
4. **Encrypted storage** if contacts or history move to the server; today they are only in the browser.
5. **Never run `mock` SMS in production** (it prints verification codes to the log).
6. Secret management: `.env` only, rotate keys, never commit; keep `backend/data/` git-ignored.
7. Privacy policy and consent text reviewed before real users.
8. Logging without personal data (no phone numbers or message text in logs outside mock mode).

## 7. Recommended task ownership (suggestion for the team to confirm)

| Member | Next work |
|---|---|
| **Sandala Guna Gireesh** (lead) | Integration and release owner: merge order, checkpoints, final demo script, backend security items 1–2, AI trial with an API key (30–50 questions against the safety rules) |
| **Paanchananam Sai Keerthan** | Android: Capacitor branch, permissions, `VITE_API_BASE_URL`, device testing on Android, Play Store policy notes |
| **Ketan Guthala** | ML and fall rule: resume rep annotation/calibration only when the lead approves; collect consented, mat-based fall-like and floor-exercise recordings; measure false alarms of the fall rule |
| **Chittela Tej Avinash Reddy** | QA and SMS: fill in the iPhone/Android result tables above, accessibility pass on the emergency screen, choose and register an Indian SMS provider (DLT) and test with team phones only |

## 8. Commands

Backend (PowerShell, terminal 1):

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
$env:MOVEGUARD_SMS_PROVIDER = "mock"
.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Frontend (terminal 2):

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\frontend
npm install
npm run dev
```

Open http://localhost:5173. For a phone on the same Wi-Fi: `npm run dev:phone`, then open the `https://<PC-IP>:5173`
address and accept the certificate warning.

Checks (run all before every commit):

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\frontend; npm test; npm run lint; npm run build
```

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\backend; .venv\Scripts\python -m unittest discover -s tests -v
```

Results on 2026-12-14 after this QA pass: frontend **136 tests passed** (12 files), lint **0 warnings**,
production build **passed**; backend **23 tests passed**.

## 9. Known bugs and limitations

- iPhone fixes in section 4 are not re-tested on a device yet.
- Specific iPhone failures from the owner's test are not recorded yet.
- No Android device test yet.
- AI mode and real SMS have never run against the real services.
- Fall rule is experimental and unvalidated; manual SOS is the main control.
- Phase 5 form model is an experimental baseline (0.62 test accuracy, side view no verdict).
- Occasional implausible trunk-lean value from a badly tracked frame.
- localStorage data is unencrypted and per browser; Safari and the installed iPhone app do not share it.
- No user accounts, no API authentication, in-memory rate limits.
- No wake lock: the phone may auto-lock during a workout.
- Speech recognition availability varies (Chrome sends audio to Google).

## 10. Final demonstration sequence

Run backend in **mock** mode; say aloud that nothing is really sent.

1. **Dashboard and onboarding**: state that this is movement screening for education, not diagnosis.
2. **Camera page, front view**: start camera, full-body check, do 3–5 squats; show rep count, angles, target reps.
3. **Side view**: depth target and observations; show the session summary and feedback (say the form model is experimental).
4. **Ask coach drawer** during the workout: "How many reps have I done?", "How deep was my last rep?" (rule-based or AI, label shown).
5. **Safety message**: type "my knee hurts" and show the fixed stop-and-rest response with emergency options.
6. **Safety page**: show the saved contact (masked), consents and mock verification.
7. **Practice check-in**: countdown, then "I'm okay" (nothing sent).
8. **SOS**: press SOS, show the 5 s grace, then the help screen: tap-to-call buttons (open the dialer, do not call),
   the "TEST MODE: no SMS was sent" status, and the pre-filled SMS fallback.
9. **Results**: history list, CSV export, print to PDF.
10. **Install** as an app (PWA) and close with the limitations slide: no real SMS, no automatic ambulance call,
    fall detection experimental.
