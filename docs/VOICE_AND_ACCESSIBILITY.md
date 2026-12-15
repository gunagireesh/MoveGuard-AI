# Voice, languages and accessibility

## Languages

English, Tamil, Hindi and Telugu. All everyday screens, corrections and emergency messages are translated, and a test checks that no text or number slot is missing.

**A native speaker has not checked the Tamil, Hindi and Telugu texts.** Do this before real use, starting with the emergency texts (`EmergencyOverlay`, `features/assistant/safety.ts`).

Still in English only:

- physiotherapist and administrator screens
- step-by-step text in the exercise library
- the detailed squat report and the built-in (offline) coach answers
- PDF and CSV files, because PDF's built-in fonts have no Indian scripts. **Print** makes a report in the chosen language

Emergency messages are fixed texts. They are never translated by a live AI.

## Spoken guidance

Off until turned on in **Settings** or during a workout. It speaks rep numbers, hold time every 10 seconds, and optional corrections, one at a time and not repeated within 12 seconds. It uses the phone's own voices. If there is no voice for the language, the app says so and shows the text.

Coach answers can use the ElevenLabs voice. When it fails, the phone's voice takes over. Telugu uses a different ElevenLabs model from the others; see the [model list](https://elevenlabs.io/docs/models). Real Tamil, Hindi and Telugu audio has not been checked by listening.

## Voice commands

Off until turned on. Start, pause, resume, stop, repeat, progress, library, help.

- **Stop** always asks first. "Do not stop" never ends a workout.
- English words work in every language.
- Every command also has a visible button.
- The browser may send the sound to its maker (Google or Apple) to understand it. The app says this before you turn it on.
- If the browser cannot listen, the switch is off and the app says why.

## Accessibility

- Buttons at least 44 pixels high, large rep counter, one clear action per screen
- Larger text and high contrast in **Settings**
- Every control has a name for screen readers (checked automatically on 20 pages)
- Visible keyboard focus; less motion when the phone asks for it
- Charts have a table; meaning is never shown by colour alone

Not done: a test with a real screen reader user.
