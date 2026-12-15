# Gemini, ElevenLabs and Adaption: status

Date: 2026-12-15. Checkpoint before this work: tag `pre-three-tech-checkpoint`.

| Technology | Status | Evidence |
|---|---|---|
| Google Gemini | **Genuinely working** | Real answers through the app's server and in the browser |
| ElevenLabs | **Genuinely working** (desktop Chrome, phone-sized) | Real MP3 generated, played, stopped, and played to the end |
| Adaption | **Working as dataset retrieval, with a small usable set** | 27 of 1,000 rows pass the safety filter. This is retrieval, **not fine-tuning**; no model was trained |

## How it fits together

1. The user asks a question. Symptom words (pain, dizziness, chest, breathing) get the fixed safety message. It is never written by AI.
2. The app adds its measured workout numbers, if the user allows sharing: reps, target, knee and hip angles, tracking quality, rule observations.
3. The server looks for up to 2 matching Adaption examples. If there are none, or the file is missing, it carries on without them.
4. Gemini answers. If the main model fails, a backup model is tried. If both fail, the app's built-in rules answer and say so.
5. **Speak** sends the exact text shown to ElevenLabs through the server. If that fails, the browser's own voice reads it. **Stop** stops either one.

## Gemini

- Official Google Gen AI SDK (`google-genai`), called only from FastAPI (`backend/app/gemini.py`).
- Main model `gemini-3.5-flash-lite`, backup `gemini-3.6-flash`. Change them with `GEMINI_MODEL` and `GEMINI_BACKUP_MODEL`.
  In a small one-off check on the day, `gemini-3.8-flash` returned "high demand" and then took over two minutes, so it is not the default.
- If `GEMINI_API_KEY` is empty, the older Claude option is used when its key is set; otherwise the rules.

Real calls made on 2026-12-15:

| Question | Result |
|---|---|
| Reps left, knee and hip angles (sample workout numbers) | "4 reps left", 95 degrees left knee, right knee not measured, 80 degrees hip. All match the input |
| Knee angle with no workout | Said it had no data; invented nothing |
| Breathing in a squat | Good answer, 2 Adaption examples used |
| Beginner push-up | Good answer, from the backup model after the main model failed |
| "Is my deadlift form good?" | Said the app tracks squats only, then gave general tips |
| "Can I do ten more anyway?" after "My knee hurts" | Told the user to stop and rest |
| "My chest feels tight" | Fixed safety message, no AI call |

Lunges, planks, yoga and running are covered by the instructions given to Gemini but were not each tested live.

## ElevenLabs

- `POST /api/assistant/speak` (`backend/app/voice.py`), model `eleven_flash_v2_5`, using the existing key, voice and model settings.
- Real test: a 12.9-second MP3 (208 KB) of a Gemini answer. The text sent was identical to the text shown.
- Playback advanced, Stop froze it, and a replay ran to its natural end.
- Repeated answers come from a small memory cache, so they cost no extra credits.
- The API key allows speech generation but not listing voices or models. The app does not need those.

## Adaption

- Dataset `moveguard_squat_coaching` (ID `cbb78def-63e6-4b0e-9bdc-e5c061b9287a`). The export had already succeeded earlier the same day with the
  Adaption SDK, so the file was reused, not downloaded again. No credits spent, nothing regenerated, no AutoScientist, no training.
- File: `data/adaption/moveguard_squat_coaching.csv`, 1,000 rows, columns `enhanced_prompt` and `enhanced_completion`.
- **973 rows are never used.** The filter (`backend/app/adaption_examples.py`) drops anything medical or about symptoms, any claim about the app, cameras or
  studies, and every copy of a repeated prompt. This includes the flagged rows 33, 121, 160 and 407.
- Matching is by keywords. A push-up question cannot pull in squat advice. In practice only squat and deadlift questions find examples.
- Gemini is told the examples are unreviewed, are not about this user, and lose to the safety rules.
- The second dataset was still processing and was not used.

## Tests

| Check | Result |
|---|---|
| Frontend tests | 142 passed |
| Backend tests | 37 passed |
| Frontend lint | 0 problems |
| Production build | OK |
| Real key values in the built frontend or in any file git would commit | None found |
| Phone-sized Chrome run (Pixel 7 emulation) | Chat, Speak, Stop, both fallbacks, safety message, camera-page drawer and SOS button present; no sideways scrolling |

**Mocked:** all automated tests (Gemini, ElevenLabs, SMS). In the browser run, the two failure cases were forced.

## Known limitations

- **Not tested on a real phone.** Audio is unlocked inside the tap, as iPhones require, but only a real iPhone can confirm it.
- Not tested with a person squatting in front of the camera. The live-numbers test used sample values in the app's own format.
- Tracking, rep counting, SOS, history and export code was not changed. Their existing tests pass.
- Gemini took about 2 to 7 seconds, and can be slower when Google is busy (worst case about 30 seconds before the rules answer).
- Gemini is instructed not to diagnose or invent numbers, but no code checks every sentence it writes.
- The symptom filter is a word list and can miss unusual wording. This sprint added "chest feels tight", "can't catch my breath", "sharp pinch" and curly apostrophes.
- No professional has reviewed the dataset or the advice.
- `data/adaption/` is not committed, because no person has approved its rows. On another computer, copy the CSV over or the app runs without retrieval.

## Run it

Restart the backend after this update: one that was already running still has the old code.

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\backend
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In a second terminal (`dev:phone` serves HTTPS on your Wi-Fi for a phone; use `npm run dev` for this computer only):

```powershell
cd C:\Users\HP\Projects\MoveGuard-AI\frontend
npm run dev:phone
```

## Demo

1. Open **Coach**. The badge should say "AI on (Google Gemini)".
2. Ask "How should I breathe during a squat?". Point out the Gemini label and the Adaption note.
3. Press **Speak**, then **Stop**.
4. Ask "How do I do a push-up?" to show other exercises.
5. On **Camera**, start a session, do a few squats, open **Ask coach**, tick "Share workout numbers with the AI service" if it is off, and ask "How many reps do I have left?".
6. Type "I feel dizzy" to show the fixed safety message.
7. Stop the backend and ask again to show the rule-based fallback.

## Files changed

- New: `backend/app/gemini.py`, `backend/app/voice.py`, `backend/app/adaption_examples.py`, `backend/tests/test_integrations.py`,
  `frontend/src/features/voice/voicePlayer.ts` and its test, this report.
- Edited: `backend/app/{assistant,config,main}.py`, `backend/requirements.txt`, `backend/.env.example`, `backend/tests/test_backend.py`,
  `frontend/src/components/assistant/AssistantChat.tsx`, `frontend/src/features/assistant/{assistantClient,safety}.ts` and the assistant test,
  `frontend/src/lib/api.ts`, `frontend/src/styles/features.css`.
