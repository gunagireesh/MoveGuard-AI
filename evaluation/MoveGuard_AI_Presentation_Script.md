---
title: "MoveGuard AI: Presentation Script"
date: "15 December 2026"
---

*This script is written to be spoken. It is about 10 minutes at a natural pace. Pause where it says so. Replace any bracketed note with your own words.*

# 1. Opening introduction

Good morning. My name is [your name], and this is MoveGuard AI.

MoveGuard AI uses a phone or laptop camera to help people with their exercises. It counts repetitions, gives observations about movement, and includes an AI coach that answers questions. I will show you how it works, and I will also tell you clearly what it cannot do yet.

# 2. Problem statement

Most of us have done a squat or a push-up with poor form. Nobody was there to tell us. Written instructions help, but they cannot see our own body.

Some people also have trouble reading small text, using both hands, or reaching a phone during a workout. Others need someone to notice if they feel unwell. And when we exercise alone, we have no record of how our sessions are going.

# 3. Why MoveGuard AI is needed

The problem is simple to describe, but hard to solve well. A useful app needs to watch the movement, explain what it sees in plain words, and stay honest about what it cannot see. It also needs to respond to questions, speak clearly, and help in an emergency without making decisions it cannot make.

*(pause)*

# 4. Proposed solution

MoveGuard AI does four things.

First, it uses the camera to find 33 points on the body. It runs in the browser, so the video is never uploaded or saved.

Second, it counts repetitions and measures angles for squats. It also has camera modules for six other exercises, but I must be clear that those have only been tested with computer-made poses, not with real people.

Third, it has an AI coach. The coach is powered by Google's Gemini. It answers questions about your own workout, and about exercise in general.

Fourth, it has safety features. A fixed safety message appears when a person mentions pain or dizziness. There is a help button and a safety check-in. Emergency numbers open the phone's dialer, and the user presses call.

# 5. System architecture

The system has three layers.

The **browser** is the React web app. It handles the camera, the counting, the observations and the screens.

The **backend** is a FastAPI server written in Python. It holds the keys for the AI and voice services, so the browser never sees them.

The **outside services** are Gemini for answers, ElevenLabs for the spoken voice, and an optional SMS provider for emergency alerts.

*(pause)*

A simple way to remember it: the camera stays on the device, the answers come from the server, and the emergency actions always need the person's own decision.

# 6. Main features

Here are the main features.

- Camera tracking for squats, with repetition counting and angle measurements.
- Observations about depth, knee alignment and trunk lean, with their limits stated.
- An AI coach with a source label on every answer.
- Speak and Stop for spoken answers.
- A safety message for pain, dizziness and breathing trouble.
- SOS, a safety check-in with a countdown, and a practice mode.
- Workout history, with CSV and print export.

I will show you some of these in a moment.

# 7. Technology explanation

**React and TypeScript** build the screens. **Vite** runs the development server.

**MediaPipe Pose** is Google's open model that finds body points in each camera frame. We turn those points into angles, and then into counts and observations.

**FastAPI** is the Python web framework for the backend.

**Gemini** is Google's AI model. We call it from the backend only.

**ElevenLabs** turns text into speech.

**Adaption** is a service that generated a set of coaching examples for us. I will explain exactly how we used it in a moment.

# 8. AI integration explanation

Here is what happens when you ask the coach a question.

First, the browser checks the question for words like pain or dizziness. If it finds one, it shows the fixed safety message, and no AI is called.

Second, if the question is about how many repetitions are left, the answer is calculated from the measurements, with no AI.

Otherwise, the question goes to our backend. The backend adds up to two matching examples from the Adaption dataset, and the workout numbers if the user has allowed it. Then it calls Gemini.

Before the answer is shown, it is checked. If it contains code, raw data, or pieces of the examples, it is thrown away, and the backup model is tried. If that fails too, the built-in rules answer, and the screen says so.

*(pause)*

Now let me be clear about Adaption. We generated a dataset of one thousand examples. A safety filter keeps only the rows that pass. Only twenty-seven of the one thousand pass. We retrieve up to two that match the question. **We did not fine-tune a model.** We did not train anything. And no person has reviewed those examples yet.

# 9. Live demonstration narration

*(Open the dashboard.)*

Here is the dashboard. The main actions are in the menu.

*(Open the camera and start a squat session.)*

The browser has found the body. You can see the skeleton over the body. The camera is working entirely on this device.

*(Do five squats.)*

Each completed squat adds one to the count. A shallow movement is shown separately, so it is not counted as a repetition.

*(Open the measurements.)*

These are the knee and hip angles, and the observations. I want to point out that these are observations, not a diagnosis. The camera cannot see a rounded back.

*(Open Coach. Ask: "How many repetitions do I have left?")*

The answer is worked out from the measurements. It says how many repetitions are done and how many are left.

*(Ask: "How should I breathe during a squat?")*

This answer comes from Gemini, and the label says so.

*(Press Speak. Let it play for a few seconds, then press Stop.)*

The spoken text is exactly the same text as on the screen. Stop ends the audio at once.

*(Type: "My chest feels tight".)*

This is the fixed safety message. The AI is not used for this. The message tells the user to stop and to seek help.

*(Open Safety and settings. Turn on practice mode. Press SOS.)*

This is practice mode. Nothing is sent. Nothing is dialled. In a real emergency, the user presses call on the 112 link, and MoveGuard never does it for them.

*(Open History. Export a CSV if there is time.)*

Here is the saved session, with the repetitions and the duration.

# 10. Testing and results

Let me tell you what we tested, and what we did not.

The app has about 280 automated frontend tests and 60 backend tests. All of them pass. The lint check reports no errors, and the production build succeeds.

These tests use computer-made poses and fake services. They check the logic and the failure paths. They do not prove that counting is accurate for real people.

We also made real calls to Gemini and ElevenLabs, and recorded the results. A twelve-second spoken answer was generated and played.

What we have not done is test the camera with a group of real people, or test the app on a real iPhone or Android phone since the latest changes. Real SMS alerts have not been tested either.

*(pause)*

# 11. Limitations

Here are the honest limits.

Only squats have been studied. The other six exercises have camera modules, but no real person has tested them.

The thresholds are starting values. They have not been checked against labelled repetitions.

The camera cannot see a rounded back, so the app cannot warn about one.

Accounts and cloud saving need a cloud project, and that project is not set up yet.

Fall detection is experimental, and it does not contact anyone by itself.

The Tamil, Hindi and Telugu texts have not been checked by native speakers. The exercise library has not been reviewed by a professional.

# 12. Future development

The next steps are clear.

First, test all seven exercises with real people, on phones, and correct their limits.

Second, set up the cloud project, so accounts and saving work for real users.

Third, have native speakers and a physiotherapist review the texts and the exercise library.

Fourth, have a person review the Adaption examples, before deciding whether any training is worth doing.

Fifth, test on iPhone and Android, and consider a native app.

# 13. Conclusion

MoveGuard AI combines camera-based movement analysis, an honest AI coach, spoken answers and careful safety features in one simple web app.

It is not a medical device, and it does not replace a trainer, a doctor or a physiotherapist. What it does offer is a clear, honest first step: counting, feedback with its limits stated, and a safety design that always leaves the final decision to the person.

Thank you. I am happy to take questions.
