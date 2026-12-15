# MoveGuard AI: presentation speaker notes (v3, 11 Dec 2026)

Team THE FANTASTIC FOUR · Unscripted '26 · Track 04. Same text as the PPTX notes pane. About 1 minute per slide.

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

**PLACEHOLDER:** if you add a verified injury statistic, say it with its source in one sentence. If not, remove the [ADD] line before submitting and keep the Track 04 framing.

## Slide 3: 02 Solution

**SAY:** MoveGuard AI transforms an ordinary smartphone camera into an explainable squat movement screening assistant. Four steps: camera setup, body tracking, movement analysis, corrective feedback. All four already run in our prototype, and this is a real screenshot of its results page.

**TECHNICAL:** MediaPipe Pose gives 33 landmarks per frame in the browser. We compute joint angles, detect each repetition, compare per-rep measurements with reference values, and map consistent observations to a curated exercise library. The screenshot came from a public dataset video played through a test camera, not from a live user.

**EMPHASISE:** A rep counter counts. MoveGuard explains: every observation shows the measured value, the reference and how sure it is. Note the 'Not measured in this view' cards: it refuses to guess what the camera cannot see.

**LIKELY QUESTION:** "Has a real person used it live?" Not yet in a recorded test. Live-camera testing is part of our finale plan.

## Slide 4: Why MoveGuard AI

**SAY:** Why MoveGuard AI? Compared with checking yourself in a mirror, wearing sensors, or using a generic pose or rep-counter app, we combine three things: only an existing camera, joint angles measured per rep, and an explanation with certainty for every observation, with video processed in the browser.

**TECHNICAL:** This is a qualitative comparison of product categories, not a benchmark. "Varies" means it depends on the specific product.

**EMPHASISE:** The difference is explainability and honesty about certainty, not more sensors.

**LIKELY QUESTION:** "Which apps did you compare against?" We compared categories, not named products, and we have not benchmarked any. We avoid claims we have not tested.

## Slide 5: 03 Impact

**SAY:** We split impact into what works today and how we will validate it. Today: one camera and no wearables; joint-angle measurements for every rep; observations that show value, reference and certainty; six reported areas; and 85 frontend plus 46 Python tests passing.

**TECHNICAL:** Test counts come from our Phase 6A test report (10 Dec 2026); the code has not changed since. The validation plan: rep-level detection after manual rep labels, with the target metric fixed before training; angle accuracy against manual measurement; a feedback-understanding pilot; and agreement with a qualified reviewer.

**EMPHASISE:** Nothing in the validation column is a result yet. Our only model number, an experimental baseline, is a footnote on slide 10 because it is limited by video-level labels.

**LIKELY QUESTION:** "So what accuracy do you have?" No rep-level accuracy yet, because there are no rep labels yet. We will not quote one until we can measure it honestly.

## Slide 6: 04 AI feedback layer: roadmap

**SAY:** The AI feedback layer has a clear order. Rule-based checks produce structured movement findings. Those findings pass an exercise-library check. Then a feedback writer turns them into plain language: rule-based templates today, and an Adaption-tuned model next.

**TECHNICAL:** Adaption plan: data is structured findings paired with reviewed feedback text (9 hand-written drafts, pending review). Prepare with Adaptive Data (prompt and completion columns, every row reviewed). Train with AutoScientist on a supported base model, if compatible. Test on held-out findings: correct description, library-only exercises, safe wording.

**EMPHASISE:** The core app works without the Adaption model, because rule-based text is the fallback. Adaption does not train our squat-video classifier. The language model never decides what the movement was. Optional Gemini and ElevenLabs roles are on slide 9.

**LIKELY QUESTION:** "Why not let the language model analyse the video?" Because measurements must be checkable. The rules decide; the language model only explains, and it can be switched off.

## Slide 7: 05 Architecture

**SAY:** Video is processed on the device. MediaPipe, feature extraction, rep detection and rule-based checks run in the browser and produce structured findings. Today the rule-based logic produces everything the user sees.

**TECHNICAL:** Solid boxes are built; dashed orange is experimental; dashed grey is planned. The session-level classifier runs in the app but is shown for comparison only and does not decide feedback or exercises. Planned: a FastAPI backend that receives findings only and calls the Adaption-tuned model; if that model is unavailable, the rule-based text is shown.

**EMPHASISE:** Video stays local. The classifier does not decide the output.

**LIKELY QUESTION:** "Then why have a classifier at all?" It is our path to a rep-level model once rep labels exist. Until it is validated, it stays out of the user-facing decision.

## Slide 8: 06 Tech stack

**SAY:** The frontend is React, Vite and TypeScript with MediaPipe Pose Landmarker running in the browser. Machine learning uses Python, NumPy, pandas and scikit-learn, with ONNX export.

**TECHNICAL:** The experimental model is exported to JSON and ONNX and matched to the Python pipeline in a parity test. FastAPI, Adaption, Gemini, ElevenLabs and hosting are planned. There is no database in the prototype: the last session stays in the browser tab only.

**EMPHASISE:** Feasibility: 85 frontend tests and 46 Python tests pass, and lint and build are clean (Phase 6A report).

**LIKELY QUESTION:** "Why no database?" Privacy and simplicity; history and accounts come later and only with consent.

## Slide 9: Optional: Gemini API and ElevenLabs

**SAY:** Gemini and ElevenLabs are optional, each with one defined job. Gemini helps produce draft feedback variations and candidate training examples from validated findings, always reviewed by a human and checked against our exercise library and safety rules. ElevenLabs gives short spoken cues during the set and reads the summary aloud.

**TECHNICAL:** Neither is integrated yet. Both sit after our findings, so they never decide what the movement observation is.

**EMPHASISE:** These target the Best Use of Gemini API and Best Use of ElevenLabs special mentions, but the core app works without them.

**LIKELY QUESTION:** "Isn't Gemini doing the same job as Adaption?" No: Gemini helps draft and review examples, and is a possible backup; the Adaption-tuned model is the main feedback writer.

## Slide 10: Extra: prototype and evidence

**SAY:** This is what exists today. Steps 1 to 8 of the user journey work in the prototype; comparing sessions is planned. Built, experimental and not-started parts are listed separately.

**TECHNICAL:** Dataset: Mendeley Data, DOI 10.17632/kgbb3yn47p.3, CC BY 4.0, with 150 squat videos from 25 participants and video-level Good/Bad labels. Evidence: 85 frontend and 46 Python tests pass. Our experimental session-level baseline was right on 8 of 13 held-out sessions (62%) from 4 unseen people. It is limited by video-level labels and a small test set, is not used for feedback, and is not our final model.

**EMPHASISE:** Privacy by design: video processed in the browser, not uploaded or stored. Safety: educational movement observations, not a diagnosis or injury prediction.

**LIKELY QUESTION:** "Is 62% good enough?" No, and we do not rely on it. That is why feedback is rule-based today and rep labelling is our next step.

## Slide 11: 07 Team

**SAY:** We are The Fantastic Four: Sandala Guna Gireesh (lead, app and camera), Paanchananam Sai Keerthan (ML and data), Ketan Guthala (backend and AI feedback) and Chittela Tej Avinash Reddy (pitch and testing), from Amrita Vishwa Vidyapeetham, Chennai Campus.

**TECHNICAL:** 8-hour finale plan: hour 0 to 1 setup and phone camera flow; 1 to 3 FastAPI feedback endpoint with template fallback; 3 to 5 connect the Adaption model if ready, otherwise polish the fallback; 5 to 6 live-camera testing; 6 to 7 optional voice cues; 7 to 8 demo and pitch rehearsal.

**EMPHASISE:** The plan has a fallback at every step, so the demo works even if an optional integration does not.

**LIKELY QUESTION:** "What if the Adaption model is not ready?" The rule-based feedback already works, so we polish it and show the Adaption plan.
