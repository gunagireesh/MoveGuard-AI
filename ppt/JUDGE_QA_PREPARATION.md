# MoveGuard AI: judge Q&A preparation

Team THE FANTASTIC FOUR · Unscripted '26 · Track 04. Every answer reflects the project state on 10 Dec 2026 (Phase 6A). If a fact changes before the pitch, update it here first.

**Rule for every answer:** say what is built, what is experimental and what is planned. Never quote a number that is not in our reports.

## Problem and users

**1. Why squats only?**
A focused scope is something we can build, label and check properly in the time we have. The squat is a basic movement in gym training and sport. The same pipeline (landmarks, angles, rep detection, findings) can extend to other movements later, but we do not claim that today.

**2. Who is this for?**
College students, gym-goers and amateur athletes who train without a coach watching. Physiotherapists are secondary users who could review measured observations. We have no physiotherapist partnership.

**3. What evidence do you have that this problem matters?**
We take the problem from the Unscripted '26 Track 04 brief, which links small movement mistakes to sports and fitness injuries. We have not done our own user study and we do not quote injury statistics.

**4. Can MoveGuard predict or prevent injuries?**
No. It reports movement observations, such as knees moving inward or a shallow depth, with measured values. It is educational and is not a diagnosis, medical advice or injury prediction.

## Solution and innovation

**5. How is this different from a rep counter or a fitness app?**
A rep counter counts. MoveGuard measures joint angles per rep, compares them with reference values, explains each observation with the measured value, says when tracking is not reliable enough, and suggests exercises from a curated library.

**6. What happens when the camera can't see something?**
The app withholds a verdict. For example, squat depth and trunk lean are not judged from the front view, and a session-level verdict is not given for side view. Only reps with reliable tracking are used.

**7. Does the user need any hardware?**
Only a phone or laptop with a camera and a supported browser. No wearables or extra sensors.

## AI, data and models

**8. What AI is actually running today?**
MediaPipe Pose Landmarker (33 landmarks per frame, in the browser) and our rule-based analysis and feedback engine. An experimental session-level logistic regression model also exists and is exported to ONNX. The Adaption feedback model is planned.

**9. What is the 62%?**
Our experimental session-level baseline classified 8 of 13 held-out sessions correctly (from 4 participants it had never seen). Macro-F1 was 0.61 and a simple rule baseline scored 0.54. The test set is small, and it is not our final model.

**10. Why not train on the video labels directly?**
The dataset labels are per video (Good/Bad), not per rep. A "bad" video can contain good reps. Training a rep-level classifier on video labels would teach it wrong answers, so manual per-rep labelling is our next step.

**11. Which dataset do you use?**
Mendeley Data, multi-view fitness squat videos, DOI 10.17632/kgbb3yn47p.3, CC BY 4.0. It has 150 squat videos from 25 participants. Our pipeline extracted 1,666 reps, and we excluded 5 duplicate video pairs.

**12. How many reps have you labelled?**
None yet. A rep annotation tool and a calibration process are built, but labelling is postponed. We will not report rep-level accuracy until labels exist.

**13. What exactly does Adaption do in your project?**
It is for the language feedback model only. Our Python classifier finds the pattern, and an Adaption-tuned language model turns validated findings into plain explanations. Adaption does not train the squat-video classifier.

**14. What is your Adaption data?**
Structured movement findings paired with reviewed feedback text. Today we have 9 hand-written draft examples, pending human review. Nothing has been uploaded or trained.

**15. How will you test the Adaption model?**
On held-out findings, checking that the fault description is correct, that exercises come only from our library, and that the wording stays safe (no diagnosis). If the model is unavailable or fails these checks, rule-based template feedback is shown.

**16. How do you stop the language model from making things up?**
It only receives structured findings, never raw video. Exercises must come from the curated library, and outputs are checked against safety rules, with the template engine as fallback.

**17. What would Gemini and ElevenLabs add?**
Both are optional and not integrated. Gemini could draft feedback variations and candidate training examples for human review. ElevenLabs could give spoken cues during the set and read the summary aloud. The core app works without them.

## Feasibility, privacy and safety

**18. Is the prototype working?**
Yes for the core flow: camera setup, pose tracking, rep counting, per-rep measurements, rule-based feedback across 6 areas and a results page. Our Phase 6A report has 85 frontend tests and 46 Python tests passing, with lint and build clean. It has not been tested with real users yet.

**19. Where does the video go?**
It is designed to be processed in the browser and not uploaded or stored. The planned backend would receive structured findings only. The last session stays in the browser tab.

**20. Who reviewed your exercise library?**
No professional has reviewed it yet. It has 8 curated exercises, and a qualified review is pending. We say this openly.

**21. Is it clinically validated?**
No. We make no clinical claims. A future step would be comparing observations with a qualified reviewer, once one is arranged.

**22. What will you build during the 8-hour finale?**
Polish the camera flow on phones, add the FastAPI feedback endpoint with the template fallback, connect the Adaption model if training is done, and add voice cues if time allows.

**23. What is your biggest risk?**
Rep-level labels. Without them we cannot train or honestly evaluate a rep-level classifier, which is why it is next on our plan.

**24. How would you measure impact?**
Planned measures: whether pilot users understand what to change, rep-level detection quality after labelling, and agreement with a qualified reviewer. None of these are measured yet. The "under 2 minutes" assessment time is a target, not a result.
