# Squat form model: limitations

> Status: experimental baseline, not approved as the final classifier (owner review, 2026-12-10).

**What the model is.** A small logistic regression that says whether a whole squat session resembles the "good form" or "bad form" videos of one public dataset.
**What it is not.**
- It is not a diagnosis, an injury-risk assessment, or a medical device.
- It does not judge individual repetitions.
- It does not name a specific fault. The per-rep observations from Phase 3 do that, and they are separate.

## Data

- **Small:** 58 sessions from 19 people were used to fit the final model. The test set is 13 sessions from 4 people. All numbers have wide uncertainty, and no claim of general accuracy is made.
- **Labels are per video.** Nobody has verified a single repetition. A "bad" video may contain good reps and the other way round.
- **"Bad" is not one thing.** The dataset does not say which fault a bad video shows (shallow, fast, uneven, knees inward, …), so the model learns a mix.
- **The public dataset has defects.** Five pairs of byte-identical videos exist, three of them with opposite labels. All were excluded, but more undetected label noise is possible.
- **Narrow population and setting.** 25 young adults, a fixed camera setup, 15 fps phone video, and portrait framing. Other people, cameras, distances and lighting may behave differently.

## Performance

- Held-out test: 8 of 13 correct (accuracy 0.62, macro-F1 0.61), and 3 of 6 good sessions were flagged as bad.
- **Side view is unreliable** (cross-validated macro-F1 about 0.54). The app shows no verdict for side view.
- Front view is better (CV macro-F1 about 0.73 to 0.77; test 5 of 7). That is still a rough pattern match.
- Probabilities are not verified as calibrated, so no confidence percentage is shown.

## Inputs

- The inputs are 2D MediaPipe landmarks from one camera. Front-view knee angles are front-plane angles, not true flexion.
- Timing features (rep, descent and ascent duration) carry real weight in the model. Squatting slowly or quickly on purpose changes the result.
- Knee inward movement is a 2D proxy. In the training data its coefficient is small and slightly negative, so it does not behave like a clinical valgus measure.
- Sessions with fewer than 3 reps, under 80% tracking during reps, or a missing joint measurement get "Not enough data".
- Inputs more than 4 standard deviations from the training mean get "Uncertain".

## What would improve it

1. Fill the rep annotation template, with two reviewers per rep, to get verified rep-level labels and fault types.
2. Record more people, with consent, across more camera setups.
3. Re-check calibration once there are more than about 200 sessions.
4. Revisit the side-view model, for example with view-specific models, once there is enough side data.
