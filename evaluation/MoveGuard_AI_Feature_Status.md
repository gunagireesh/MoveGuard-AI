# MoveGuard AI: Feature Status

Status as of 15 December 2026, from the source code, the project's own test results and status documents in `docs/`.

## Status labels

| Label | Meaning |
|---|---|
| **Tested (automated)** | Covered by automated tests. These use synthetic poses, fake services or a browser with a fake camera. They do not prove accuracy on people. |
| **Real-device pending** | Implemented, but not tested on a real phone or with a real person. |
| **Experimental** | Built, but its accuracy or safety is not validated. Shown with a warning. |
| **Simulated** | Uses a stand-in service, a mock provider or test data. No real message, call or account is involved. |
| **Needs setup** | Built, but needs the owner's external account (for example, a Supabase project) before it can run. |
| **Not implemented** | Not in the code, or deliberately left out. |
| **Planned** | On the roadmap only. |

## Movement analysis (camera)

| Feature | Status | Evidence and limits |
|---|---|---|
| Camera access and pose tracking (MediaPipe Pose Landmarker, in the browser) | Tested (automated) / Real-device pending | Browser check with a fake camera. Video is processed on the device and is not uploaded. |
| Full-body check and "move farther" guidance | Tested (automated) / Real-device pending | Synthetic poses. |
| Squat rep counting | Tested (automated) / Real-device pending | Rule-based counter. Thresholds are starting values, not validated on labelled reps. |
| Squat knee and hip angles, front and side views | Tested (automated) / Real-device pending | Front-view knee angles are 2D front-plane angles, not true knee bend. Side view measures only the near side. |
| Squat depth, knee-alignment, trunk-lean observations | Tested (automated), rules not validated | Movement observations only, never diagnoses. |
| Tracking-quality checks | Tested (automated) | Shown to the user when tracking is weak. |
| Squat session summary and results page | Tested (automated) | Session history stored on the device. |
| Experimental session-level form model | Experimental | Test accuracy 0.62 on 13 sessions (4 people). Side view is near chance, so the app shows no side-view verdict. The owner did not approve it as final. |
| Movement consistency score | Tested (automated) / not validated | Implemented as a rule-based score. Not validated. |
| Push-up, lunge, plank, deadlift, yoga, running modules | Tested (automated, synthetic poses) / **Real-device pending** | Camera modules exist for all six. No real person has been tested with them. |
| Rounded-back detection | Not implemented | The camera has no points along the spine. The app says so for deadlifts. |
| Distance, pace, watch data | Not implemented | Running gives time and cadence only. |
| Exercise photos or videos | Not implemented | The library uses drawings. |

## AI coach

| Feature | Status | Evidence and limits |
|---|---|---|
| Gemini coach through FastAPI (`gemini.py`) | Tested (automated, fake model) and real calls recorded | Real calls on 15 Dec 2026 are recorded in `docs/THREE_TECHNOLOGY_STATUS.md` (they were not re-run for this report). |
| Workout context sent to the model (numbers only, no images, optional) | Tested (automated) | The user can turn sharing off. |
| Internal JSON never shown in replies | Tested (automated) | Committed locally as `49afb27`. Not yet pushed. |
| Replies rejected if they contain code, JSON, prompt text or copied dataset text | Tested (automated) | Rejected replies go to the backup model, then to the rules. |
| Backup model and rule-based fallback | Tested (automated) and real (recorded) | The backup model answered once in the recorded checks. |
| Rep-count questions answered from measurements | Tested (automated) | Exact wording, no AI call. |
| Red-flag safety message (pain, dizziness, breathing, chest, fainting) | Tested (automated) | The fixed message is written by people, not AI. Tamil, Hindi and Telugu wording is not reviewed by native clinicians. |
| Exercise questions beyond squats | Real-device pending | The coach can answer general questions about the seven exercises, but does not measure them unless the camera module is running. |

## Voice

| Feature | Status | Evidence and limits |
|---|---|---|
| ElevenLabs text-to-speech through the server (`voice.py`) | Tested (automated, fake service) and real MP3 recorded | A 12.9-second MP3 was generated and played on desktop Chrome (15 Dec 2026, per the project record). Not tested on a phone. |
| Speak and Stop controls | Tested (automated) and browser-checked | |
| Browser speech fallback when ElevenLabs is unavailable | Tested (automated) | Depends on the browser. |
| Spoken guidance and voice commands | Real-device pending | Chrome and Edge only. Safari may not support them; the buttons still work. |
| Voice check-in numbers | Experimental | Off by default. |

## Adaption (dataset retrieval)

| Feature | Status | Evidence and limits |
|---|---|---|
| Dataset `moveguard_squat_coaching` (ID `cbb78def-63e6-4b0e-9bdc-e5c061b9287a`, 1,000 rows) | Implemented | Generated through Adaption's SDK. |
| Safety filter (drops medical, app-claim and duplicate rows) | Tested (automated) | 27 of 1,000 rows pass. |
| Retrieval of up to 2 matching examples for the prompt | Tested (automated) | Retrieval only. The examples are unreviewed. |
| Fine-tuning or a custom Adaption model | **Not done** | AutoScientist was not used. No model was trained. |
| Quality score "7.3/10, Grade B" | **Not verified** | Not found in any project file. Do not quote it until the source is checked. |
| 208-row coaching CSV (`data/adaption/moveguard_coach_training.csv`) | Draft, not uploaded | 0 of 208 rows reviewed by a person. Not sent to Adaption. |
| 9 hand-written feedback drafts (`adaption/drafts/`) | Draft, not uploaded | All pending human review. |

## Emergency and patient assistance

| Feature | Status | Evidence and limits |
|---|---|---|
| Emergency contact with consent settings | Tested (automated) | Stored on this device only. |
| Contact verification by SMS code | Simulated | Mock provider in development. Real SMS is not tested. |
| Manual SOS button | Tested (automated) and browser-checked | 5-second grace period before an automatic alert, if the user allowed alerts. |
| Safety check-in with countdown and cancellation | Tested (automated) and browser-checked | 15-second default, 5 to 120 seconds allowed. |
| 112 and 108 dialer links | Tested by checking the link address | The user presses call. Nothing is dialled automatically. |
| Prefilled SMS fallback | Tested (automated) | The user presses Send. |
| Automatic SMS to a verified contact | Simulated | Mock provider. Real provider (Twilio) not configured or tested. |
| Location sharing | Real-device pending | Only with consent, at alert time, over HTTPS. |
| Emergency history | Tested (automated) | Device storage. |
| Practice mode | Tested (automated) and browser-checked | Nothing is sent. |
| Possible-fall detection | Experimental | Not validated. No fall recordings exist. Only opens the check-in. |
| Automatic ambulance dispatch or automatic calls | Not implemented | Deliberately left out. |

## History, reports and accounts

| Feature | Status | Evidence and limits |
|---|---|---|
| Workout history (repetitions, duration, summaries) on this device | Tested (automated) | localStorage. Not encrypted by the app. |
| CSV export | Tested (automated) | |
| PDF and print export | Real-device pending | Generated with jsPDF. |
| Daily dashboard information | Tested (automated) | |
| Accounts, sign-in, password reset, account deletion | Needs setup | Tested only against a local stand-in with a PostgreSQL engine. No hosted Supabase project was used. |
| Cloud saving and sync | Needs setup | Same limit as accounts. |
| Caregiver, physiotherapist and administrator screens | Needs setup | English only for some screens. Physiotherapist registration is checked by a person. |
| Exercise library (30 exercises) | Tested (automated) for content | Not reviewed by a professional. |
| Four interface languages (English, Tamil, Hindi, Telugu) | Real-device pending | Not checked by native speakers. |

## Mobile and platform

| Feature | Status | Evidence and limits |
|---|---|---|
| Responsive layout at phone (360 and 390 px), tablet and desktop sizes | Tested (browser, emulated sizes) | No sideways scrolling in the checks. |
| PWA manifest and service worker | Tested (build) / Real-device pending | Installability not yet tested on a phone. |
| Android phone | Real-device pending | Not tested. |
| iPhone (Safari) | Real-device pending | Not tested after the latest changes. |
| Native Android or iOS app | Not implemented | Capacitor is possible but not added. |
| Push notifications | Not implemented | |
