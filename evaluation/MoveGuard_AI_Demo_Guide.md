---
title: "MoveGuard AI: Live Demonstration Guide"
date: "15 December 2026"
---

# Before the demo

**Set up (15 minutes before):**

1. Start the backend and the frontend, using the commands in the report (Section 5).
2. Open http://localhost:5173 in Chrome on the demo laptop. Allow the camera.
3. Open the Coach page. The badge should show the AI is on (Google Gemini). If it shows rules only, say so and carry on; the rule-based answers still work.
4. Check the Speak button plays a short answer. Check the volume.
5. Have a phone ready on the same Wi-Fi, running `npm run dev:phone`, only if you intend to show the phone. Do not promise the phone demo unless you have tested it that day.
6. Stand where the whole body is in frame, about 2 to 3 metres from the camera, side-on for the squat demo.
7. Have a glass of water and a chair nearby. Do not push the squats beyond what is comfortable.

**Honesty line to say first:** "The camera counts squats and gives observations. It does not diagnose, and nobody has tested it on a large group of people yet."

# Demo at a glance

| Time | Section | What the evaluator sees |
|---|---|---|
| 0:00 to 0:30 | Problem and solution | Your opening sentence, the dashboard |
| 0:30 to 1:30 | Camera tracking and squats | Skeleton, repetition count |
| 1:30 to 2:00 | Observations and results | Measured numbers, observations |
| 2:00 to 3:00 | AI coach | Gemini answer, source label |
| 3:00 to 3:30 | Adaption context | Spoken explanation (examples are used internally) |
| 3:30 to 4:00 | Speak and Stop | ElevenLabs audio |
| 4:00 to 5:00 | Safety features | Safety message, SOS practice |
| 5:00 to 6:00 | History and export | History list, CSV or print |
| 6:00 to 7:00 | Limits and roadmap | Feature Status document |

The 2-minute demo uses only 0:00 to 0:30, 0:30 to 1:30, 2:00 to 3:00 and 3:30 to 4:00. The 5-minute demo drops the history and roadmap parts. The 7-minute demo is the full list above.

# Step-by-step (7-minute demo)

## Step 1: Problem and solution (0:00 to 0:30)

- **Open:** the dashboard.
- **Do:** nothing yet; point at the page.
- **Evaluator should observe:** the name, the short setup steps, the navigation.
- **Say:** "Many people do squats with poor form and nobody to check it. MoveGuard AI uses a phone or laptop camera to count repetitions and give observations, and an AI coach to answer questions."
- **Technology:** React, Vite (the web app).

## Step 2: Camera and pose tracking (0:30 to 1:00)

- **Open:** the Camera page (workout page). Start a squat session. Choose side view.
- **Do:** allow the camera. Stand where the body is fully visible.
- **Evaluator should observe:** the skeleton drawn over the body, and a message about whether the whole body is in view.
- **Say:** "The camera finds 33 body points. This runs in the browser, so the video stays on this device."
- **Technology:** MediaPipe Pose (in the browser).

## Step 3: Perform squats and read the repetition count (1:00 to 1:30)

- **Do:** do 5 squats, slowly and with control. Pause at the top.
- **Evaluator should observe:** the count rising by one per completed squat, and the target and repetitions left.
- **Say:** "The counter moves from standing to the squat and back. A shallow movement is shown as too shallow, not as a repetition."
- **Technology:** rule-based repetition counter, joint-angle calculations.

## Step 4: Measurements and observations (1:30 to 2:00)

- **Do:** open the live panel or the results page.
- **Evaluator should observe:** knee and hip angles, trunk lean (side view), the tracking share, and the observations with their measured values.
- **Say:** "These are movement observations, not diagnoses. The camera cannot see a rounded back, and the app says so. Front-view knee angles are two-dimensional, not true knee bend."
- **Technology:** angle geometry, observation rules, feedback engine.

## Step 5: The AI coach (2:00 to 3:00)

- **Do:** open Coach. Ask: "How many repetitions do I have left?"
- **Evaluator should observe:** the exact answer, from the measured numbers, for example "You have completed 5 out of 10 repetitions. You have 5 reps left." The label says it is a rule-based answer, because rep counts are answered from the measurements.
- **Then ask:** "How should I breathe during a squat?"
- **Evaluator should observe:** an AI-labelled answer (Google Gemini) in plain language.
- **Say:** "Rep counts come straight from the measurements. Other questions go to Gemini, with the workout numbers only if I allow it. The reply is checked before it is shown, so code or raw data cannot appear in it."
- **Technology:** FastAPI backend, Google Gemini API (`gemini-3.5-flash-lite`, backup `gemini-3.6-flash`).

## Step 6: Adaption context (3:00 to 3:30)

- **Do:** point at the Gemini label on the answer.
- **Evaluator should observe:** the label shows the answer came from Gemini. The examples are not displayed on screen.
- **Say:** "Adaption gave us a generated dataset of coaching examples. We filter it for safety, and only 27 of its 1,000 rows pass. The system retrieves up to two matching examples. We did not fine-tune a model, and the examples are not reviewed by a person yet."
- **Technology:** Adaption dataset, keyword retrieval.

**Caution:** the examples are used inside the system and are not shown to the user. Do not say they are visible on screen.

## Step 7: ElevenLabs voice (3:30 to 4:00)

- **Do:** press Speak on the Gemini answer. Press Stop halfway through.
- **Evaluator should observe:** audio plays, Stop ends it immediately.
- **Say:** "The text we speak is exactly the text on the screen. If the voice service is unavailable, the browser's own voice reads it instead."
- **Technology:** ElevenLabs text-to-speech through the backend; browser speech as the fallback.

## Step 8: Safety features (4:00 to 5:00)

- **Do:** type "My chest feels tight" in the coach. Show the safety message. Then open Safety and settings and show the practice mode. Press SOS in practice mode.
- **Evaluator should observe:** the fixed safety message, with no AI answer. In practice mode, the screens appear and nothing is sent.
- **Say:** "Symptom words always get the same fixed message, written by people. The AI cannot change it. Nothing is dialled or sent automatically. The help screen has the 112 and 108 links, and the user presses call. Practice mode sends nothing."
- **Do not say:** "The app calls an ambulance" or "The app detects injuries".

## Step 9: Results and history (5:00 to 6:00)

- **Do:** open Results, then History. Export a CSV if time allows.
- **Evaluator should observe:** the saved session, with repetitions, duration and observations. The CSV file opens.
- **Say:** "Workouts are saved on this device. With an account, they would also be saved to the owner's cloud project. That part is built but needs the project set up."

## Step 10: Limits and roadmap (6:00 to 7:00)

- **Do:** open `MoveGuard_AI_Feature_Status.md` on the laptop, or show the summary in the report.
- **Evaluator should observe:** the honest labels.
- **Say:** "Only squats have been studied in the project. Push-ups, lunges, planks, deadlifts, yoga and running have camera modules, but no real person has tested them yet. Accounts need a cloud project. Real SMS is not tested. Next steps are real-person testing on phones, native-speaker checks and a professional review."

# Live demo tips

- If the camera does not start, check the browser's camera permission, and check that no other app is using the camera.
- If Gemini is slow (it can take up to about 30 seconds when busy), say so and show the rule-based answer. The rule-based answer also works if the backend is stopped.
- If Speak does not play, show that the browser voice is the fallback, or skip the step and say so.
- Do not press the 112 or 108 links in the demo. Showing that the link exists is enough.
- Do not trust the repetition count for a person you have not tested. Say so if asked.
- Keep the squats slow and comfortable. Stop if anything hurts.

# If there is only time for the 2-minute demo

1. Dashboard and the one-sentence problem (0:00 to 0:30).
2. Squats with the count (0:30 to 1:30).
3. Ask "How many reps do I have left?" and read the answer (1:30 to 2:00).
4. Press Speak (2:00 to 2:30), then Stop.
5. Close with the limits in one sentence.
