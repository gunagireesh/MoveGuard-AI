# Exercise assistant and emergency features (2026-12-14)

Built on top of Phase 6A. Checkpoint before this work: tag `pre-feature-expansion-checkpoint`.

## Architecture

```
Browser (React)                                   backend/ (FastAPI, holds secrets)
  MediaPipe landmarks ─► SquatAnalyzer ─► live numbers
        │                         │
        │                         └─► WorkoutContext (numbers only) ─► /api/assistant/chat ─► Claude
        └─► DistressDetector (experimental) ─► check-in screen
  Profile, contact, consent, history: localStorage (this device)
  Emergency screen ─► tel:112 / tel:108 / tel:contact (user presses call)
                   └► /api/emergency/notify (verified number only) ─► SMS provider (none | mock | twilio)
                   └► sms: link with the alert pre-filled (fallback; user presses Send)
```

## AI exercise assistant

- Chat on its own page (`/assistant`) and as a drawer on the Camera page that never stops the camera.
- Context sent: exercise, view, reps and target, shallow attempts, phase, tracking quality and issues, knee / hip / trunk angles,
  last rep depth category and observations, session observations and limitations. Never images or video. The user can switch sharing off.
- Every answer is labelled **AI-generated**, **Rule-based answer** or **Safety message**.
- Red flags (pain, dizziness, chest pain, breathing difficulty, fainting, numbness, discomfort…) are caught on the device and again on the
  server, and always get the fixed safety message (stop, rest, seek help, 112 if severe) plus an "Open emergency options" button. No AI is called.
- No key / server down / AI error: the rule-based assistant answers and says why.
- Voice: optional speech input (Chrome sends audio to Google; the UI says so) and read-aloud (speechSynthesis).

## Emergency contact and consent (Safety & Settings, `/safety`)

- Fields: contact name, relationship, country code, mobile number; plus the user's own first name for the alert. Nothing else.
- Validation: India +91 = 10 digits starting 6–9 (a leading 0 is removed); other codes 6–12 digits; E.164 length 8–15.
- Verification: 6-digit SMS code to the contact (only when the server has an SMS provider). Without it the contact stays **Not verified**,
  and MoveGuard never sends automatic SMS to an unverified number. Changing the number removes verification.
- Consents (each can be changed or withdrawn; removing the contact withdraws its consents): contact may be notified; share location in an
  alert; alert on no answer to a check-in (off by default, needs the first); share workout numbers with the AI.
- Stored only in this browser's localStorage (not encrypted by the app). The server keeps no contact list.

## SOS, check-in and alerts

- SOS button (camera page, always visible): stops the workout, opens the help screen. If the user allowed contact alerts, MoveGuard waits
  5 s ("Alert now" / "Don't alert") and then alerts the contact.
- Check-in: pauses the workout, beeps, asks "Are you okay? Do you need assistance?" with a countdown (15 s default, 5–120 s).
  "I'm okay" cancels and resumes. "I need help" opens help and alerts the contact at once (if allowed). No answer opens help, and alerts the
  contact only if the user opted in to no-response alerts.
- Help screen: one-tap `tel:112` (national emergency), `tel:108` (ambulance, Tamil Nadu), `tel:<contact>`. These open the dialer; the user
  presses call. MoveGuard never auto-dials and says it cannot dispatch an ambulance.
- Alert status is exact: "accepted by the SMS provider, delivery not confirmed", "TEST MODE: recorded, not sent", "could not be sent after N
  attempts" (with retry and the SMS fallback), or "NOT sent automatically" with the reason and a pre-filled SMS the user must send.
- Location: requested from the browser only at alert time and only with consent; a map link is added only if a valid position was obtained.
- "What MoveGuard has done" list on screen, and an emergency history on the Safety page.
- Practice mode (Safety page): the same screens, nothing sent, no workout stopped.

## Possible-fall detection: what is and is not supported

Signals the pipeline has: 33 MediaPipe landmarks with visibility, per frame, from one 2D camera. Rule (`features/emergency/distressDetector.ts`):
upright torso (≤30° from vertical) seen within 2 s before the torso becomes near-horizontal (≥60°), then it stays ≥55° and nearly still
(hip moves < 0.25 torso lengths) for 3 s. Frames without clear shoulders and hips are ignored; a gap > 2 s drops the candidate. One alert until
the person is upright again.

**This is not validated fall detection.** No fall recordings exist in this project. It was checked only with synthetic poses (unit tests) and
one dataset squat video (no false alarm in 25 s of side-view squats with ~55° trunk lean). Known misses: falls toward or away from the camera
(the torso shortens instead of tilting), falls out of the frame, slow collapses. Known false alarms: lying down for floor exercises or stretching.
Therefore it only opens the check-in; it never contacts anyone by itself, and no-response alerts are a separate opt-in. Loss of tracking is
never treated as a fall. The manual SOS is the primary safety control.

## Mobile and Android

- PWA: `public/manifest.webmanifest`, icons, `public/sw.js` (production builds only; caches the app shell; never caches `/api`).
  Chrome reported no installability errors on `vite preview` other than the test browser being incognito.
- Capacitor: possible (the app is a static Vite build) but not added: it needs the Android SDK, a native camera-permission setup
  (`CAMERA` in AndroidManifest, WebView `onPermissionRequest`), and HTTPS-equivalent origins for MediaPipe WASM.
- Browser limits (not tested on a real phone yet): the camera needs HTTPS (`npm run dev:phone`); `tel:` and `sms:` links work on phones, not
  on most desktops; iOS may need `sms:number&body=` instead of `?body=`; geolocation needs HTTPS and a user prompt; vibration is Android-only;
  speech recognition is Chrome/Edge only; a web page cannot run in the background with the screen off, so no background monitoring, no
  automatic SMS from the phone itself, and no automatic calls.

## Tests

- Frontend (vitest): assistant (safety, intents, measured-only answers, client fallback, no images sent), profile (phone validation,
  consent rules), emergency (message, links, notify paths: no contact, no consent, practice, unverified, manual SMS, test mode, provider
  failure, rejected verification, location only with permission), distress heuristic (synthetic), history (storage, CSV).
- Backend (unittest): phone, red flags, Claude call with a fake client, verification flow, expiry, attempt limit, notify (mock, location,
  unverified, permanent and transient failures, rate limit, free-text rejection).
- Browser: Chrome's fake camera with a dataset squat video + mock SMS server: live reps, assistant with live context, no false check-in,
  finish, history, CSV. Built-in browser: Safety page (invalid number rejected, mock verification, consents), practice check-in timeout,
  real check-in "I'm okay" cancel, real no-response alert (mock), SOS with grace period (mock), mobile layout. `tel:` links checked by their
  href, never pressed.
