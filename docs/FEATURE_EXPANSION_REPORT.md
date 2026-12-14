# MoveGuard AI: assistant and emergency features, final report (2026-12-14)

Work is in `C:\Users\HP\Projects\MoveGuard-AI`, branch `main`, commits `cb9a2c0` and `058ad7c` on top of tag
`pre-feature-expansion-checkpoint` (Phase 6A, `3f975ea`). Nothing was pushed. Every earlier feature was kept, and all 85 earlier tests still pass.
Design and details: `docs/ASSISTANT_AND_EMERGENCY.md`.

## 1. Implemented and tested

- **Exercise assistant.** A chat page (`/assistant`) and an "Ask coach" drawer on the Camera page. The drawer does not stop the camera or the session.
  - It reads the live workout: reps and target, angles, tracking quality and issues, duration, last-rep depth and the rule-based observations. It only states measured values and says "not measured" otherwise.
  - Each answer is labelled AI-generated, Rule-based answer or Safety message.
- **Rule-based fallback.** It works with no API key, with the server down, or when the AI fails, and it says why it was used. It covers progress, depth against a target, tracking, knee and hip angles, duration, form, squat technique, warm-up, cool-down, rest, tiredness, routine, breathing and motivation.
- **Safety screen for symptoms.** Pain, dizziness, chest pain, breathing difficulty, fainting, numbness or discomfort always get a fixed message: stop, rest, seek help, call 112 if severe. The message has an "Open emergency options" button. No AI is called for these, and the app never diagnoses.
- **Emergency contact.** Collects name, relationship, country code and mobile number, plus the user's own first name for the alert. Numbers are validated and invalid ones are rejected. The contact can be edited and removed, and the stored number is masked on screen.
- **Consent controls.** Four switches: notify the contact, share location, alert on no answer (off by default) and send workout numbers to the AI. Each can be changed or withdrawn, and removing the contact withdraws its consents. There is also a "Delete all my data" button.
- **SOS button** on the workout page. It stops the workout and opens the help screen. Contact alerts wait 5 s with a "Don't alert" option.
- **Safety check-in.** It pauses the workout, beeps and asks "Are you okay? Do you need assistance?" with an adjustable countdown (15 s by default).
  - "I'm okay" cancels the alert and resumes the workout.
  - "I need help" opens the help screen and alerts the contact.
  - No answer opens the help screen. It alerts the contact only if the user opted in.
- **Help screen.**
  - One-tap buttons open the dialer for 112, 108 and the contact.
  - The alert status is reported exactly, and there is a retry button.
  - When automatic SMS is not possible, it offers a pre-filled SMS.
  - Location is added only with consent and a valid position.
  - A "What MoveGuard has done" log is shown on screen and kept as emergency history on the device.
- **Practice mode** for the check-in and SOS screens. Nothing is sent and no workout is stopped.
- **Backend (FastAPI).**
  - A Claude proxy that keeps the API key on the server.
  - Verification of the contact's number by a 6-digit SMS code.
  - Emergency SMS that goes only to verified numbers, with the text built on the server, retries and rate limits.
  - SMS providers: none, mock (never sends) and Twilio.
- **Workout tools.** Target reps (shown as "8 / 12" with a "target reached" message), a depth target (side view), a rest timer, voice rep counting, voice input and read-aloud in the chat, and beginner onboarding on the Dashboard.
- **History and export.** Completed sessions are saved on the device (up to 30). The Results page lists them by date and rep count and shows each summary. It can export a CSV or print / save as PDF. The Dashboard stats now come from saved sessions.
- **PWA.** Manifest, icons and a service worker that is active in production builds only and never caches `/api`. Chrome reported the app as installable; its only installability error was that the test browser was in incognito mode.
- **Mobile layout.** Bottom tab bar with Home, Camera, Coach, Results and Safety; a full-screen emergency screen; a bottom-sheet assistant; smaller floating buttons.

## 2. Partially implemented

- **Possible-fall detection** is an experimental, unvalidated rule. It looks for a sudden change from upright to lying, followed by 3 s of stillness, and it only opens the check-in.
  - No fall data exists in this project. It was tested only on synthetic poses and one dataset squat video, where it gave no false alarm.
  - It can miss falls toward or away from the camera and slow collapses. Floor exercises can trigger it.
  - Lost tracking is never treated as a fall.
  - Manual SOS is the main control.
- **AI integration** is coded and unit-tested with a fake client, but no real Claude call was made because no key was configured.
- **Twilio SMS** is coded but has never sent a message (no account).
- **Capacitor / Android app:** assessed only, not added (see 4).

## 3. Needs external API credentials

- **AI assistant:** `ANTHROPIC_API_KEY` in `backend\.env`. The default model is `claude-opus-5-5` at low effort, with server-side refusal fallbacks on. Both the model and the effort can be changed in `.env`.
- **Automatic emergency SMS and contact verification:** an SMS provider. Twilio needs `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and a sender number or Messaging Service. SMS to Indian numbers also needs DLT registration. A local provider such as MSG91 would need a small adapter in `backend/app/sms.py`.
- **Without credentials:** the assistant uses the rule-based fallback, contacts stay "Not verified", and alerts fall back to a pre-filled SMS that the user sends.

## 4. Needs Android / native permissions (none tested on a real phone)

- **Camera:** browsers allow it only over HTTPS (`npm run dev:phone`). A Capacitor app would need the `CAMERA` permission and WebView permission handling.
- **Calls and SMS:** `tel:` and `sms:` links open the dialer and SMS app on phones, and do nothing useful on most desktops. iOS may need `&body=` instead of `?body=`.
- **Location:** needs HTTPS and the browser permission prompt at alert time.
- **Vibration** works on Android only. **Speech recognition** works in Chrome and Edge only, and Chrome sends the audio to Google.
- **Not possible from a web page:** background monitoring with the screen off, sending SMS from the phone automatically, and automatic calls. These would need a native app with `SEND_SMS` / `CALL_PHONE` permissions, which Play Store policy restricts.

## 5. Emergency features: simulated vs genuinely operational

| Feature | Status |
|---|---|
| SOS, check-in, help screen, countdown, cancel | **Operational** in the browser (tested) |
| Tap-to-call 112 / 108 / contact | **Operational as `tel:` links** (href checked, never pressed). Opens the dialer only; no auto-dial, no ambulance dispatch |
| Pre-filled SMS to the contact | **Operational as an `sms:` link**: the user must press Send |
| Automatic SMS to the contact | **Simulated only** (mock provider, nothing sent). Real sending needs Twilio credentials and has not been tested |
| Contact verification by code | **Simulated only** (mock). Without an SMS provider, contacts show "Not verified" |
| Location in the alert | **Coded and unit-tested.** The browser permission flow was not exercised (the location consent was off in the browser run) |
| Possible-fall detection | **Experimental heuristic**, not validated |
| Ambulance dispatch, automatic emergency calls | **Not implemented**: no authorised integration exists |

## 6. Files

There are 68 files in total: 53 new and 15 changed. Nothing was deleted.

**New backend files**
- `backend/app/`: `main.py`, `config.py`, `assistant.py`, `sms.py`, `verification.py`, `emergency_message.py`, `phone.py`, `ratelimit.py`, `__init__.py`
- `backend/tests/`: `test_backend.py`, `__init__.py`
- `backend/requirements.txt`, `backend/.env.example`

**New frontend files**
- Assistant: `src/features/assistant/` (`context.ts`, `safety.ts`, `ruleAssistant.ts`, `assistantClient.ts`, tests)
- Emergency: `src/features/emergency/` (`distressDetector.ts`, `emergencyContext.ts`, `emergencyMessage.ts`, `notify.ts`, `location.ts`, `emergencyLog.ts`, tests)
- Profile: `src/features/profile/` (`profileStore.ts`, `phone.ts`, tests)
- History: `src/features/history/` (`history.ts`, test)
- Other features and helpers: `src/features/voice/speech.ts`, `src/lib/api.ts`, `src/lib/useBackendStatus.ts`, `src/test/memoryStorage.ts`
- Components: `src/components/assistant/*` (2), `src/components/emergency/*` (3), `src/components/profile/*` (2), `src/components/workout/*` (2)
- Pages: `src/pages/Assistant.tsx`, `src/pages/Safety.tsx`
- Styles and app files: `src/styles/features.css`, `public/manifest.webmanifest`, `public/sw.js`, `public/icons/*` (3)

**New docs:** `docs/ASSISTANT_AND_EMERGENCY.md` and this report.

**Changed files**
- `.gitignore`, `CLAUDE.md`, `README.md`, `backend/README.md`
- `frontend/index.html`, `frontend/vite.config.ts` (`/api` proxy)
- `src/App.tsx`, `src/main.tsx`, `src/config/navigation.ts`, `src/components/layout/BottomNav.tsx`
- `src/components/squat/SquatLivePanel.tsx`, `src/hooks/useSquatSession.ts` (pause / resume, history save)
- `src/pages/CameraAssessment.tsx`, `src/pages/Dashboard.tsx`, `src/pages/Results.tsx`

## 7. Tests, lint and build

- **Frontend:** `npm test` passed 135 tests in 12 files (85 earlier + 50 new). `npm run lint` (oxlint) gave 0 warnings. `npm run build` passed. The production bundle contains no test hook and no secrets.
- **Backend:** `python -m unittest` passed 23 tests.
- **Browser end to end** (Chrome fake camera playing a real dataset side-view squat video, plus the mock SMS server):
  - The session counted 3 reps of 10 and gave no false check-in during the squats.
  - With the live data, the assistant answered "3 out of 10 repetitions" and depth questions.
  - Finishing the session saved it to history, and the CSV downloaded. There were no console errors.
- **Built-in browser checks:**
  - An invalid number was rejected, mock verification worked, and the consents were saved.
  - In practice mode, the check-in timed out and the help screen opened.
  - In a real check-in, "I'm okay" cancelled it.
  - In a real check-in with no answer, the alert was recorded by the mock server and nothing was sent.
  - SOS waited out the 5 s grace period and then raised a mock alert.
  - The chat answered in rule mode, and "my knee hurts" got the safety message.
  - The mobile layout was checked.
- **Not tested:**
  - A real camera with a real person.
  - A real phone.
  - A real Claude call.
  - Real SMS.
  - The geolocation permission prompt.
  - A real fall.

## 8. Known limitations and security considerations

- **Fall heuristic:** unvalidated (see 2). Do not present it as fall detection.
- **Storage:** the contact, consents and history are stored in browser localStorage. The app does not encrypt them; they are protected only by the device and browser profile. There are no user accounts, so each browser has one profile. The server stores no contacts.
- **Server data:** verification codes are kept as salted hashes in memory only. Tokens are HMAC-signed with a server secret, either `MOVEGUARD_SERVER_SECRET` or a generated file `backend/data/server_secret` (git-ignored). Restarting the server clears pending codes and in-memory rate limits.
- **Abuse protection:** alerts go only to verified numbers, use fixed message text, and are rate-limited (3 per number per 10 min). The rate limiter is per process, which is enough for this prototype but not for multi-server deployment. There is no user authentication on the API yet. That is acceptable on localhost and needs to be added before any public deployment.
- **Data sent outside:** the AI receives only questions and workout numbers, never images, and the user can turn this off. Chrome speech recognition sends audio to Google; the app says so, and it is off until used.
- **Mock mode** prints verification codes in the server log. Never use it in production.
- **Pre-existing Phase 3 issue:** in the fake-camera run, one rep showed "trunk lean up to 169°", caused by a badly tracked frame. I did not change this code.

## 9. How to run

PowerShell, terminal 1 (backend):

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
$env:MOVEGUARD_SMS_PROVIDER = "mock"
.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

PowerShell, terminal 2 (frontend):

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\frontend
npm run dev
```

Open http://localhost:5173. Use `npm run dev:phone` for a phone on the same Wi-Fi (HTTPS).

- **AI:** add `ANTHROPIC_API_KEY=...` to `backend\.env` and restart the backend.
- **Tests:** `npm test`, `npm run lint` and `npm run build` in `frontend`. `.venv\Scripts\python -m unittest discover -s tests -v` in `backend`.

## 10. Suggested tasks for the team

1. **Real-camera and real-phone test.** Run squats front and side on an Android phone over HTTPS. Try SOS, the dialer (do not complete the call), the SMS link to a team member, the location prompt and the PWA install.
2. **Trial the AI with an API key.** Review 30 to 50 typical and tricky questions against the safety rules, then tune the system prompt or effort level if needed.
3. **Choose and register an SMS provider for India** (DLT templates for the alert and code messages). Add the adapter, then test with team phones only.
4. **Collect consented recordings** of safe, mat-based fall-like movements and floor exercises before trusting or tuning the fall heuristic, and measure its false alarms and misses.
5. **Plan user accounts and server-side storage** with encryption before any multi-user or public deployment. Add API authentication at the same time.
6. **Have a professional review** the assistant's fixed advice texts (warm-up, cool-down, rest, routine) along with the Phase 6A exercise library.
7. **Do an accessibility pass**: screen reader on the emergency screen, contrast and larger text.
8. **Decide on Capacitor** if a native Android app is wanted (camera permission, app-store policy on calls and SMS).
