---
title: "MoveGuard AI: Evaluator Questions and Answers"
date: "15 December 2026"
---

# Scope and accuracy

**1. What does MoveGuard AI actually do today?**
It counts squat repetitions from a phone or laptop camera, gives rule-based movement observations, answers exercise questions with an AI coach (Google Gemini), speaks answers aloud (ElevenLabs), and provides safety features: a fixed safety message, SOS, a check-in, and dialer links to 112 and 108. Workouts are saved on the device.

**2. Is it a medical device or a diagnostic tool?**
No. It gives observations about movement, not diagnoses, injury predictions or medical advice. It is not validated as a medical device and makes no clinical claims.

**3. How accurate is the repetition counter?**
Accuracy on real people has not been measured. The automated tests use synthetic poses and a fake camera. The thresholds are starting values and have not been checked against labelled repetitions. We will not give an accuracy figure until that study is done.

**4. Has anyone tested it with real users?**
Not in a formal study. The owner reported that most features appeared to work on an iPhone, but the details were not recorded. No study with a defined group of users, and no consented outcome data, exists. Real-person and real-phone testing are listed as next steps.

**5. What is the evidence behind the AI coach answers?**
Real Gemini calls were recorded on 15 December 2026 (see the project status document), and the automated tests use fake clients. We have not measured answer quality across a broad set of questions.

**6. Why do you say "implemented, not tested on a real device"?**
Because several features (the six non-squat exercise modules, phone installation, iPhone and Android behaviour, spoken guidance on phones, PDF export) have only been tested in automated tests or in a desktop browser. We do not claim real-device results we do not have.

**7. What is the "7.3 out of 10, Grade B" Adaption quality score?**
We could not find that score in any project file, so we do not quote it. It should be checked in Adaption's own dashboard before it is mentioned.

# Technology and architecture

**8. Is the model fine-tuned on your data?**
No. The Adaption dataset (1,000 generated rows) is filtered for safety, and only 27 rows pass. Up to two matching rows are retrieved per question and given to Gemini as unreviewed reference text. No model was trained or fine-tuned.

**9. Why are only 27 of 1,000 rows used?**
The filter removes medical and symptom content, claims about the app, cameras or studies, and repeated prompts. The rest are not used. This is a conservative choice.

**10. Why does the browser not call Gemini directly?**
So the API key stays on the server. The browser sends the question and, only if the user allows it, the workout numbers. The server calls Gemini.

**11. What happens if Gemini fails or gives a bad answer?**
The backup model is tried. If that also fails, the built-in rules answer and the screen says so. A reply that contains code, JSON, internal prompt text or copied dataset text is rejected, not edited.

**12. Does the AI see the video?**
No. Video stays in the browser. The AI sees only text: the question, recent messages and, if allowed, the measured numbers.

**13. Why did the coach once show JSON?**
The model repeated its internal workout data as a code block, and the display only removed the backticks. This was fixed: internal data now travels as a separate input, and replies that contain code or JSON are rejected. The regression tests fail on the old code and pass on the new. The fix is committed locally (`49afb27`) and has not been pushed.

**14. Does the voice read something different from the text on screen?**
No. Speak sends the exact text shown to ElevenLabs through the server. If that fails, the browser's own voice reads the same text.

**15. Why is there a rule-based assistant as well as an AI?**
Rep-count questions are answered directly from the measurements, so they are exact. The rules are also the fallback when the AI is unavailable.

**16. Why is there an Anthropic/Claude option in the code?**
The backend has an older Claude path, used only when the Gemini key is empty and a Claude key is set. The default is Gemini.

**17. What data is stored, and where?**
Profile, contacts, history and the emergency log are stored in the browser's local storage on the device. The app does not encrypt them. If the owner's Supabase project is set up, accounts and synced data would go there too, but that is not hosted yet.

**18. What about privacy?**
Video does not leave the device. Contact numbers are used only for alerts the user has consented to. SMS is sent only to verified numbers, and the server holds no contact list. Location is requested only at alert time, and only if the user allows it. Remaining gaps: local storage is not encrypted, and no privacy review by a professional has been done.

# Safety and emergency

**19. What happens if someone reports chest pain?**
The app shows a fixed safety message, written by people, that says to stop and seek help. The AI is not called. For severe or sudden symptoms it points to emergency numbers.

**20. Does the app call an ambulance?**
No, and this is deliberate. The help screen offers 112 and 108 links. The user presses call. The app never dials automatically.

**21. Will my emergency contact be texted automatically?**
Only if the contact has been verified with an SMS code, the user has allowed contact alerts, and the server has an SMS provider set up. Real SMS delivery has not been tested. The only provider tested is a mock that records messages without sending them.

**22. What is the possible-fall detection?**
An experimental heuristic that opens the check-in when a sudden drop is detected. It is not validated. It does not alert anyone by itself, misses falls toward or away from the camera, and may trigger on floor exercises. No recordings of real falls exist in the project.

**23. What if the phone screen turns off during a workout?**
A web page cannot keep watching the camera with the screen off, so monitoring stops. This is a real limit.

**24. Who is responsible if someone is hurt?**
The app tells users to stop when they feel pain, and warns that it does not replace a professional. Legal and insurance responsibility has not been reviewed. The owner should take advice before any public release.

# Exercises and scope

**25. Which exercises can the camera measure?**
Squats are the main, tested exercise (front and side views). Push-ups, lunges, planks, deadlifts, yoga and running have camera modules, but they have only been tested with synthetic poses, not with real people.

**26. Can the app detect a rounded back?**
No. The camera cannot see that reliably, and the app says so.

**27. Why are front-view knee angles not "true" knee bend?**
Front-view angles are two-dimensional and measured in the front plane. The app labels them as such. Side-view measurements cover only the side nearest the camera.

**28. Is the exercise library reviewed by a professional?**
No. It has not been reviewed by a physiotherapist or trainer. Its text and the feedback drafts are marked as unreviewed.

**29. Why only squats for the experimental model?**
The model was trained on public squat videos. Its test accuracy was 0.62 on 13 sessions from 4 people, and its side-view results were near chance, so the app shows no side-view verdict. The owner did not approve it as final.

**30. How good is the experimental model?**
Not good enough to use. On a small test set its accuracy was 0.62, and it flagged half of the good test sessions as bad. It is kept as an experimental baseline only.

# Testing and quality

**31. How do you know the code works?**
Automated tests: 282 frontend tests and 60 backend tests pass on the working copy, lint reports no errors, and the production build succeeds. Those tests use fake services and synthetic poses, so they show the logic and the wiring, not accuracy on people.

**32. Why do the numbers differ between documents?**
Some older documents show earlier test counts. The latest measured counts are the ones in Section 8 of the report.

**33. What does "browser tested" mean?**
Checked in Chrome with a fake camera and a mock SMS provider, at phone and desktop sizes. It checks that buttons and screens work together. It does not check the measurements.

**34. Is the app accessible?**
Some work has been done: large controls, spoken answers, and layout checks at phone sizes. A formal accessibility audit (WCAG) has not been carried out, so compliance is not claimed.

**35. Are the translations correct?**
English is the main working language. The Tamil, Hindi and Telugu texts have not been checked by native speakers, and the safety wording has not been checked by clinicians.

# Business and next steps

**36. Who is the user?**
People starting or returning to exercise who want feedback without a trainer, and carers or physiotherapists who may later use the caregiver view. The caregiver view needs the account service, which is not yet running.

**37. What is the next milestone?**
Real-person testing of the squat measurements and the emergency flow on phones, a native-speaker and professional review, and setting up the owner's cloud project.

**38. What would make you stop or pause the project?**
Evidence that counting or observations mislead users, a real safety incident, or a failed professional review. The project is built to be paused, because every claim is marked with its evidence level.

**39. What would the Adaption fine-tuning step require?**
Human review of every row, professional approval for the exercise wording, the owner's approval, and a result that beats the current retrieval. None of these has happened.

**40. What is the cost to run it?**
Not measured for this report. Costs depend on Gemini, ElevenLabs and SMS usage, which the owner would set up with their own accounts.

**41. Can I see it run?**
Yes, through the demo guide. The demo uses a laptop camera, and the AI and voice need the owner's keys to be configured on the server.

**42. Where is the code, and what has been pushed?**
The code is in the GitHub repository `gunagireesh/MoveGuard-AI`. The latest commit (`49afb27`, the JSON fix) exists only locally and has not been pushed. Platform-upgrade work is not committed, at the owner's request.

**43. Are API keys in the code?**
No keys are in the evaluation documents. Keys are read from `backend/.env`, which is git-ignored, and from the environment. The browser never sees them.
