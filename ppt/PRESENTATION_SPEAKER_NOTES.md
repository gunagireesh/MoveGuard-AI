# MoveGuard AI: presentation speaker notes

Team THE FANTASTIC FOUR · Unscripted '26 · Track 04. These are the same notes stored in the PPTX notes pane. Aim for about 1 to 1.5 minutes per slide.

## Slide 1: Title

**SAY:** We are The Fantastic Four from Amrita Vishwa Vidyapeetham, Chennai Campus. Our project is MoveGuard AI, for Track 04, Catching Injuries Before They Happen. It turns an ordinary phone camera into an explainable squat movement screen.

**TECHNICAL:** The figure shows what the app does: it tracks body landmarks with MediaPipe Pose and measures joint angles on every squat.

**EMPHASISE:** One exercise (the bodyweight squat), one camera, no wearables. A working prototype already exists; the AI feedback layer is planned.

**LIKELY QUESTION:** "Why only squats?" A focused scope is what we can build and validate properly; the same pipeline extends to other movements later.

## Slide 2: 01 Problem

**SAY:** Small deviations such as knees moving inward, shallow depth or one side doing more are hard to see in yourself while you move. Without feedback the same pattern repeats every session. The track brief links such small movement mistakes to sports and fitness injuries, and expert checks are not always at hand.

**TECHNICAL:** These are exactly the patterns a camera can observe: knee position relative to the ankle, knee and hip angles, trunk lean, and left-right differences.

**EMPHASISE:** Primary users are college students, gym-goers and amateur athletes; physiotherapists are secondary users who could review measured observations. We do not quote injury statistics we have not verified.

**LIKELY QUESTION:** "Is there evidence these patterns cause injury?" We do not claim prediction. We describe observable movement and leave clinical judgement to professionals.

## Slide 3: 02 Solution

**SAY:** MoveGuard AI transforms an ordinary smartphone camera into an explainable squat movement screening assistant. Four steps: camera setup, body tracking, movement analysis, corrective feedback. All four already run in our prototype.

**TECHNICAL:** MediaPipe Pose gives 33 landmarks per frame in the browser. We compute joint angles, detect each repetition from the movement cycle, compare per-rep measurements with reference values, and map consistent observations to a curated exercise library.

**EMPHASISE:** A rep counter counts. MoveGuard explains: every observation shows the measured value, the reference it was compared with, how many reps showed it, and how sure the app is. It says when a view cannot measure something.

**LIKELY QUESTION:** "How do you avoid wrong feedback?" Reps with poor tracking are excluded, at least 2 reliable reps are required, and patterns seen only occasionally get no exercises.

## Slide 4: 03 Impact

**SAY:** Impact here is a mix of what is true by design, what is built, and what is still a target. Access: one existing camera, no extra sensors. Coverage: six observation areas in the prototype. Speed: under two minutes per assessment is a target we have not measured yet.

**TECHNICAL:** Our only measured model result is an experimental session-level baseline: 8 of 13 held-out sessions (62%) from 4 people it had never seen. It is not our final classifier. The next model will be rep-level, after manual rep labelling, with the target metric fixed before training.

**EMPHASISE:** We separate targets from results on purpose. Pilot size will be fixed before the pilot; expert agreement depends on arranging a qualified reviewer.

**LIKELY QUESTION:** "62% is low, why show it?" It shows the pipeline works end to end and why rep-level labels are our next step. We do not use it for the feedback users see.

## Slide 5: 04 Adaption training

**SAY:** Adaption has a clear, separate job. Our Python classifier finds the movement pattern from joint measurements. An Adaption-tuned language model turns those validated findings into simple, safe explanations.

**TECHNICAL:** Data: structured findings paired with reviewed feedback text (9 hand-written drafts exist, all pending human review). Prepare: Adaptive Data imports CSV/JSONL with prompt and completion columns; every adapted row is reviewed. Train: supervised fine-tuning with AutoScientist on a supported base model, if compatible. Test: held-out findings, checking correct fault descriptions, library-only exercises and safe wording.

**EMPHASISE:** Training has not started. Adaption does not train our squat-video classifier. Generated text is checked against the findings and the exercise library, and the rule-based text remains the fallback.

**LIKELY QUESTION:** "Why fine-tune instead of prompting a general model?" Consistent, short, safe wording tied to our exact findings format, with a model we can test against held-out cases.

## Slide 6: 05 Architecture

**SAY:** Video is processed on the device. MediaPipe, feature extraction, rep detection and the classifier run in the browser and produce structured findings. Only those findings would go to a FastAPI backend, which calls the Adaption-tuned feedback model.

**TECHNICAL:** Solid boxes are built today; the dashed orange box is experimental; dashed grey boxes are planned. The curated exercise library is the only source of recommended exercises. If the Adaption model is unavailable, the rule-based engine's template feedback is shown, which is what the prototype uses today.

**EMPHASISE:** The core value works with no backend at all; the backend adds personalised wording.

**LIKELY QUESTION:** "What exactly is sent to the server?" A findings JSON: camera view, reps counted, observation ids, measured values and references. No video and no images.

## Slide 7: 06 Tech stack

**SAY:** The frontend is React, Vite and TypeScript with MediaPipe Pose Landmarker running in the browser. Machine learning uses Python, NumPy, pandas and scikit-learn, with ONNX export.

**TECHNICAL:** The experimental model is exported to JSON and ONNX and matched to the Python pipeline in a parity test. FastAPI, Adaption, Gemini, ElevenLabs and hosting are planned. There is no database in the prototype: the last session stays in the browser tab only.

**EMPHASISE:** Feasibility: 85 frontend tests and 46 Python tests pass, and lint and build are clean (Phase 6A report).

**LIKELY QUESTION:** "Why no database?" Privacy and simplicity; history and accounts come later and only with consent.

## Slide 8: Optional: Gemini API and ElevenLabs

**SAY:** Gemini and ElevenLabs are optional, each with one defined job. Gemini helps produce draft feedback variations and candidate training examples from validated findings, always reviewed by a human and checked against our exercise library and safety rules. ElevenLabs gives short spoken cues during the set and reads the summary aloud.

**TECHNICAL:** Neither is integrated yet. Both sit after our findings, so they never decide what the movement observation is.

**EMPHASISE:** These target the Best Use of Gemini API and Best Use of ElevenLabs special mentions, but the core app works without them.

**LIKELY QUESTION:** "Isn't Gemini doing the same job as Adaption?" No: Gemini helps draft and review examples, and is a possible backup; the Adaption-tuned model is the main feedback writer.

## Slide 9: Extra: journey, prototype, data and safety

**SAY:** This is the user journey and the real state of our prototype. Steps 1 to 8 work today; comparing sessions is planned. The screenshot is our actual results page, produced from a public dataset video played through a test camera, not a live user.

**TECHNICAL:** Dataset: Mendeley Data, DOI 10.17632/kgbb3yn47p.3, CC BY 4.0: 150 squat videos from 25 participants with video-level Good/Bad labels. Those labels cannot train a reliable rep-level classifier, so manual rep annotation is our next validation step.

**EMPHASISE:** Privacy by design: video processed in the browser, not uploaded or stored. Safety: educational movement observations, not diagnosis or injury prediction.

**LIKELY QUESTION:** "Have you tested with real users?" Not yet. Tests so far use dataset videos and synthetic poses; a live-camera test by our team is next.

## Slide 10: 07 Team

**SAY:** We are The Fantastic Four: Sandala Guna Gireesh (lead), Paanchananam Sai Keerthan, Ketan Guthala and Chittela Tej Avinash Reddy, from Amrita Vishwa Vidyapeetham, Chennai Campus.

PLAN FOR THE 8-HOUR FINALE: polish the camera flow on phones, add the FastAPI feedback endpoint with template fallback, and connect the Adaption model if training is complete; optional voice cues if time allows.

**LIKELY QUESTION:** "Who does what?" Assign roles before the pitch: app and camera, ML and data, backend and AI feedback, pitch and testing.
