# Product architecture

MoveGuard AI gives movement observations for education. It does not diagnose and is not a medical device.

## The three parts

| Part | Where | Job |
|---|---|---|
| Web app | `frontend/` (React, Vite, TypeScript) | Camera, pose tracking, rep counting, reports, all screens. Works alone, without the other two |
| Backend | `backend/` (FastAPI) | Holds the AI, voice and SMS keys. Checks the sign-in. Deletes accounts |
| Supabase | `supabase/migrations/` | Accounts, saved data and access rules |

Video is analysed in the browser by MediaPipe and is never uploaded or saved.

## Two ways to run

- **On this device only** (no Supabase values): no sign-in, data stays in the browser. Care team features are off and the app says so.
- **With accounts** (Supabase values set): sign-in is required. Data is saved on the device first and then sent to the account.

## Code map (`frontend/src`)

| Folder | Content |
|---|---|
| `features/exercises` | One module per exercise behind one `Analyzer` interface, listed in `registry.ts` |
| `features/squat`, `features/pose` | The original squat analysis and pose tracking. Unchanged |
| `features/workouts` | Saved workout format, totals, comparison, consistency |
| `features/account` | Device storage, sync, import, export |
| `features/auth` | Sign-in state and error messages |
| `features/voice` | Spoken guidance, commands, ElevenLabs player with browser fallback |
| `features/assist`, `features/emergency` | Discomfort reports, help gesture, SOS |
| `features/care` | Connected care requests |
| `features/library`, `features/plans`, `features/checkin`, `features/reports` | As named |
| `i18n` | Texts in four languages |
| `pages`, `components` | Screens |

## Saving and sync

1. A change is written to the device, under the signed-in user's own key.
2. `account/sync.ts` sends it and fetches what is new: after each change, when the app opens, when the connection returns, and every minute while something is unsent.
3. Ids are made on the device and saving the same id twice stores it once, so a repeated send cannot make duplicates.
4. Entries the server refuses stay on the device and are shown as not saved.

The cloud icon shows the real state: saved, saving, number not sent, or on this device only.

Signing in on a device that already has data asks first before copying it. Originals are kept. Copying twice adds nothing.

## Backend endpoints

| Endpoint | Sign-in needed when accounts are on | Limit |
|---|---|---|
| `GET /api/health` | No. Says what is set up, never any key | none |
| `POST /api/assistant/chat` | Yes | 20 per minute |
| `POST /api/assistant/speak` | Yes | 12 per minute |
| `POST /api/contacts/verify/start` | Yes | 5 per hour, 3 per phone number |
| `POST /api/contacts/verify/check` | Yes | 20 per hour |
| `POST /api/emergency/notify` | No, on purpose: an expired sign-in must not block an SOS. A signed token proves the number was verified | 3 per number and 6 per address in 10 minutes |
| `POST /api/account/delete` | Yes | 3 per hour |

Limits are kept in memory, so they reset on restart and are not shared between several server processes.
