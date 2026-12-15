# MoveGuard AI: Architecture

## Components

| Part | Location | Runs on | Role |
|---|---|---|---|
| Web app | `frontend/` (React, TypeScript, Vite) | The user's phone or computer, in the browser | Camera, pose tracking, rep counting, observations, history, screens |
| Backend | `backend/` (FastAPI, Python) | A server the owner runs (`127.0.0.1:8000` in development) | Holds the Gemini, ElevenLabs and SMS keys, checks sign-in, sends SMS, deletes accounts |
| Accounts and data (optional) | `supabase/` migrations | Supabase (not yet set up for the owner's project) | Accounts, saved data, access rules |
| Adaption dataset | `data/adaption/` | Local file read by the backend | Example retrieval only |

Video is analysed in the browser by MediaPipe and is never uploaded or saved.

## Camera-to-feedback flow (browser)

```
Camera frame
   |
   v
MediaPipe Pose Landmarker (in the browser)   -> 33 body landmarks with visibility
   |
   v
Full-body check (are the needed points clear?)
   |
   v
Exercise module (squat, push-up, lunge, plank, deadlift, yoga, running)
   |- geometry: joint angles, trunk lean, body line
   |- filters: smoothing
   |- repetition counter (state machine)
   |- observation rules (depth, knee alignment, trunk lean ...)
   |
   v
Session summary and feedback engine -> live panel, results page, history (this device)
```

## AI coach flow (browser to backend to providers)

```
User question
   |
   v
Browser: red-flag check (fixed safety message, no AI call if matched)
   |
   |-- rep-count question --> answered from measured values (no AI call)
   |
   v
POST /api/assistant/chat  (question, recent messages, workout numbers only if the user allows)
   |
   v
Backend (FastAPI):
   1. Red-flag check again (server)
   2. Adaption retrieval: up to 2 matching examples, dataset rows that passed the safety filter
   3. Gemini call (main model, then backup model)
        - workout numbers and examples: separate internal input part
        - the question: the user's own text
   4. Output check: reject any reply with code, JSON, prompt text or copied dataset text
   5. If everything fails: rule-based answer (browser side), labelled as such
   |
   v
Answer text + source label + model name (metadata kept separate from the text)
   |
   v
Chat window (shown text)      ---- Speak ----> POST /api/assistant/speak
                                                  |
                                                  v
                                       ElevenLabs text-to-speech -> MP3 -> browser audio
                                       (if ElevenLabs fails, the browser's own voice reads the same text)
```

The text sent to ElevenLabs is the same text that is shown.

## Emergency flow

```
SOS button or check-in ("I need help" / no answer)
   |
   v
Help screen: tel:112, tel:108, tel:<contact>  (the user presses call; nothing is dialled automatically)
   |
   v (only if the user allowed alerts and the contact is verified)
POST /api/emergency/notify  (signed token proves the number was verified)
   |
   v
SMS provider: none | mock | twilio  (mock = recorded, not sent)
   |
   v
Status shown exactly: accepted by provider / test mode / failed after N attempts / not sent (with a prefilled SMS fallback)
```

An SOS does not depend on sign-in, so an expired session cannot block it.

## History and accounts flow

```
Workout or change
   |
   v
Saved on this device (localStorage, under the signed-in user's own key when accounts are on)
   |
   v (only when Supabase values are set)
Sync: after each change, on app open, on reconnection, and every minute while something is unsent
   |
   v
Supabase (accounts, saved data, access rules)
```

Without Supabase values the app runs on this device only, with no sign-in. Care-team features are then off.

## What runs where

| Service | Browser | Backend |
|---|---|---|
| Camera and pose tracking | Yes | No |
| Rep counting, observations, feedback engine | Yes | No |
| Rule-based assistant, red-flag check | Yes | Yes (red-flag check repeated) |
| Gemini | No | Yes |
| Adaption retrieval | No | Yes |
| ElevenLabs | No | Yes (browser voice is the fallback) |
| SMS | No | Yes |
| History, profile, contacts | Yes (device) | No (except optional sync to Supabase) |

## Endpoints (backend)

| Endpoint | Purpose | Sign-in when accounts are on | Limit |
|---|---|---|---|
| `GET /api/health` | Says which services are set up (never any key) | No | None |
| `POST /api/assistant/chat` | AI coach | Yes | 20 per minute |
| `POST /api/assistant/speak` | Voice | Yes | 12 per minute |
| `POST /api/contacts/verify/start` | Send contact code | Yes | 5 per hour |
| `POST /api/contacts/verify/check` | Check contact code | Yes | 20 per hour |
| `POST /api/emergency/notify` | Emergency SMS | No (on purpose) | 3 per number, 6 per address, per 10 minutes |
| `POST /api/account/delete` | Delete own account | Yes | 3 per hour |

Rate limits are kept in memory. They reset on restart and are not shared between server processes.
