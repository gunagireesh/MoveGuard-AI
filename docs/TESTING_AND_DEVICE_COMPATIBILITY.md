# Testing and device compatibility

Results from 15 December 2026, on Windows 11.

| Check | Command (in `frontend/` unless noted) | Result |
|---|---|---|
| App tests, including accounts and access rules | `npm test` | 277 of 277 pass |
| Server tests | in `backend/`: `.venv\Scripts\python -m unittest discover -s tests` | 50 of 50 pass |
| Browser checks | `npm run test:browser` | 9 of 9 pass |
| Type check and build | `npm run build` | Pass, with a notice that one file is larger than 500 kB |
| Lint | `npm run lint` | No warnings |

No test contacts an AI, voice, SMS or emergency service.

## What the tests use

- **Accounts and access rules:** the real SQL files on real PostgreSQL (PGlite), through the real Supabase client. The web part of Supabase is a small stand-in (`test-server/`). **No hosted Supabase project was used.**
- **Exercises:** computed body poses, not people.
- **Browser:** installed Chrome, with its fake camera, which shows a test pattern and no person. This proves that the camera, model and buttons work together, not that counting is accurate.

## Access rule results

| Attempt | Result |
|---|---|
| Visitor without sign-in reads any table | Refused |
| User, or administrator, reads another user's data | Nothing returned |
| User writes, changes or deletes another user's data | Refused |
| User gives themselves a role | Refused |
| Caregiver reads before approval, or after sharing stops | Nothing returned |
| Caregiver reads something not shared | Nothing returned |
| Guessing invitation codes | Stopped after 10 tries an hour |
| Unverified person uses a physiotherapist invitation | Refused |
| Anyone but the connected physiotherapist approves a plan | Refused |
| Voice numbers without consent | Refused by the database |

## Devices

| Device | Result |
|---|---|
| Chrome on Windows | Tested |
| Phone sizes 360 and 390 px, tablet 820 px, desktop 1366 px | Layout tested in Chrome on 20 pages. No sideways scrolling. All four languages on phone sizes |
| **iPhone (Safari, installed app)** | **Not tested after this upgrade.** An earlier version was tried by the owner |
| **Android phone** | **Not tested** |
| Edge, Firefox, desktop Safari | Not tested |

In the fake-camera run, Chrome without a screen lost the camera when graphics acceleration was on, so the check runs with acceleration off. Watch for "The camera stopped" in the phone test.

## Test on a phone

1. Run `npm run dev:phone` and open the shown `https://` address on the phone, on the same Wi-Fi. Accept the certificate warning.
2. Start a squat, do 10 reps, compare the count. Repeat for the other six exercises.
3. Turn the phone sideways, lock and unlock it, switch apps and come back.
4. Turn on spoken guidance in each language and listen.
5. Try voice commands. Safari may not support them: the buttons must still work.
6. Press **SOS**. Check that 112 opens the phone app, and **do not press call**.
7. Make a PDF and a CSV file and open them.
8. Add the app to the home screen and repeat step 2 there.
