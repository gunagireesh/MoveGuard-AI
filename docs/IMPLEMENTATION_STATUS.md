# Implementation status

15 December 2026. Nothing from this upgrade is committed to git. Checkpoint before it: local tag `pre-platform-upgrade-checkpoint` and `backups/MoveGuard_AI_Pre_Platform_Upgrade_2026-12-15.zip`.

## Feature completion

"Before" is the state found in the audit. "Now" is tested as described in [TESTING_AND_DEVICE_COMPATIBILITY.md](TESTING_AND_DEVICE_COMPATIBILITY.md).

| Feature | Before | Now |
|---|---|---|
| Squat analysis, feedback, experimental model | Implemented | Kept, calculations unchanged |
| SOS, safety check-in, emergency contact, practice run | Implemented | Kept, now in four languages |
| Gemini coach, ElevenLabs voice, Adaption examples | Implemented | Kept, and can now talk about all seven exercises |
| Workout history, CSV, print | Squat only | All exercises, with old squat sessions kept |
| Accounts, sign-in, reset, deletion | Not implemented | Built. **Needs your Supabase project** |
| Cloud saving, offline use, import of device data | Not implemented | Built. **Needs your Supabase project** |
| Setup in short steps, profile, units | Basic | Implemented |
| Push-up, lunge, plank, deadlift, yoga, running | Not implemented | Implemented. **Not tested with a real person** |
| Movement consistency score | Not implemented | Implemented, not validated |
| Four languages | Partly (coach) | Implemented, **not checked by native speakers**. Some parts stay English |
| Spoken guidance and voice commands | Partly | Implemented. Depends on the browser |
| Discomfort reports, help gesture | Not implemented | Implemented. Gesture is experimental |
| Voice check-in | Not implemented | Implemented. Voice numbers are experimental and off by default |
| Exercise library, favourites, plans | Partly | Implemented, 30 exercises. Drawings instead of photos. **No professional has reviewed it** |
| Progress charts, comparison, PDF | Partly | Implemented |
| Caregiver, physiotherapist, administrator | Not implemented | Built. **Needs your Supabase project** |
| Simple phone-first screens | Partly | Implemented |

## Partly done

- Physiotherapist and administrator screens, library steps, PDF and CSV are in English only.
- Caregiver alerts show only while their app is open.
- Physiotherapist registration is checked by a person. The app has no link to any register.
- Server limits are in memory, so they suit one server process.

## Not done

- Native iPhone or Android app, and push notifications.
- Photos or videos of exercises.
- Distance, pace or data from watches.
- Automatic calls. This is on purpose.
- Detecting a rounded back. One phone camera with these body points cannot do it.

## Files removed from the app

These screens were replaced. Their old versions are in `backups/superseded_2026-12-15/`, in the backup and in git: Dashboard, Camera Assessment, Results, Assistant, NotFound, and the small parts only they used. Old addresses open the new pages.

## Recommended next steps

1. Try all seven exercises on a real phone and correct the limits.
2. Create the Supabase project and follow [SUPABASE_SETUP.md](SUPABASE_SETUP.md).
3. Ask native speakers to check the texts, emergency ones first.
4. Ask a physiotherapist to review the library and the limits.
5. Before real patients: an independent security test, legal advice, a real SMS provider, and shared server limits.
