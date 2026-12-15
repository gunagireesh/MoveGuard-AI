"""Regression tests: the visible AI answer never shows workout JSON, prompt text or copied dataset text.

No network: the Gemini and Claude clients are fakes, and the voice service is replaced by a recorder.
Run from backend/:  .venv\\Scripts\\python -m unittest discover -s tests -v
"""
from __future__ import annotations

import os
import unittest
from dataclasses import replace
from types import SimpleNamespace
from unittest import mock

os.environ["MOVEGUARD_SMS_PROVIDER"] = "mock"
os.environ["ANTHROPIC_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""
os.environ["ELEVENLABS_API_KEY"] = ""
os.environ["ANTHROPIC_AUTH_TOKEN"] = ""
os.environ["MOVEGUARD_SERVER_SECRET"] = "test-secret-not-used-anywhere-else"

from fastapi.testclient import TestClient  # noqa: E402
from google.genai import types  # noqa: E402

from app import assistant, gemini, main, voice  # noqa: E402
from app.adaption_examples import Example, tokenize  # noqa: E402

WORKOUT = {
    "exercise": "bodyweight squat", "source": "live-session", "reps": 5, "targetReps": 10,
    "repsRemaining": 5, "view": "side", "kneeAngleDeg": {"left": 95, "right": None, "kind": "side-flexion"},
}
FENCED = '```json\n{"exercise": "squats", "repetitions": 5, "target_repetitions": 10}\n```\nYou have completed 5 out of 10 repetitions. You have 5 reps left.'
CLEAN = "You have completed 5 out of 10 repetitions, so you have 5 reps left. Keep up the good work!"
EXAMPLE_ANSWER = "Keep your chest up and push your hips back as you lower down, keeping your heels flat on the floor throughout."


def fake_response(text, model, finish=types.FinishReason.STOP):
    return SimpleNamespace(candidates=[SimpleNamespace(finish_reason=finish)], text=text, model_version=None)


class FakeGemini:
    """Stands in for google.genai.Client. Returns the given texts in order and records every request."""

    def __init__(self, *texts):
        self.texts = list(texts)
        self.requests = []
        self.models = SimpleNamespace(generate_content=self._generate)

    def _generate(self, model, contents, config):
        self.requests.append({"model": model, "contents": contents, "config": config})
        return fake_response(self.texts.pop(0), model)


SETTINGS = replace(main.settings, gemini_api_key="test-key", gemini_model="model-a", gemini_backup_model="model-b", elevenlabs_api_key="test", elevenlabs_voice_id="voice")


class GeminiReplyTests(unittest.TestCase):
    def ask(self, fake, context=WORKOUT, examples=None):
        return gemini.ask_gemini(SETTINGS, [{"role": "user", "content": "How many reps are left?"}], context, examples=examples, client=fake)

    def test_fenced_json_is_never_shown_and_the_backup_model_answers(self):
        fake = FakeGemini(FENCED, CLEAN)
        out = self.ask(fake)
        self.assertEqual(out["text"], CLEAN)
        self.assertEqual(out["model"], "model-b")
        for bad in ("json", "{", "```", "target_repetitions"):
            self.assertNotIn(bad, out["text"])

    def test_when_every_model_returns_internal_material_the_caller_falls_back(self):
        fake = FakeGemini(FENCED, FENCED)
        with self.assertRaises(assistant.AssistantUnavailable) as cm:
            self.ask(fake)
        self.assertEqual(str(cm.exception), "unsafe_output")

    def test_workout_context_is_a_separate_internal_part(self):
        fake = FakeGemini(CLEAN)
        self.ask(fake)
        parts = fake.requests[0]["contents"][-1].parts
        self.assertEqual(len(parts), 2)
        self.assertIn("WORKOUT_CONTEXT", parts[0].text)
        self.assertIn('"reps": 5', parts[0].text)
        self.assertEqual(parts[1].text, "USER QUESTION:\nHow many reps are left?")

    def test_no_active_workout_sends_no_context_part(self):
        fake = FakeGemini(CLEAN)
        self.ask(fake, context=None)
        parts = fake.requests[0]["contents"][-1].parts
        self.assertEqual(len(parts), 1)
        self.assertNotIn("WORKOUT_CONTEXT", parts[0].text)

    def test_missing_measurement_is_sent_as_null_not_invented(self):
        fake = FakeGemini(CLEAN)
        self.ask(fake, context={"source": "live-session", "reps": None, "targetReps": 10})
        self.assertIn('"reps": null', fake.requests[0]["contents"][-1].parts[0].text)

    def test_reference_examples_are_internal_and_never_copied_into_the_reply(self):
        example = Example(0, "Q", EXAMPLE_ANSWER, tokenize("Q"), frozenset({"squat"}))
        fake = FakeGemini(f"Good point. {EXAMPLE_ANSWER}", CLEAN)
        out = self.ask(fake, examples=[example])
        self.assertEqual(out["text"], CLEAN)
        self.assertIn("REFERENCE_EXAMPLES", fake.requests[0]["contents"][-1].parts[0].text)

    def test_plain_reply_stays_readable(self):
        fake = FakeGemini("**Keep** your chest up.\n* Breathe in as you lower.")
        out = self.ask(fake, context=None)
        self.assertEqual(out["text"], "Keep your chest up.\n- Breathe in as you lower.")

    def test_claude_reply_with_code_is_rejected(self):
        fake = SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(create=lambda **kw: SimpleNamespace(stop_reason="end_turn", model="x", content=[SimpleNamespace(type="text", text=FENCED)]))))
        with self.assertRaises(assistant.AssistantUnavailable) as cm:
            assistant.ask_claude(SETTINGS, [{"role": "user", "content": "How many reps left?"}], WORKOUT, client=fake)
        self.assertEqual(str(cm.exception), "unsafe_output")

    def test_leak_detector(self):
        self.assertTrue(assistant.leaks_internal(FENCED))
        self.assertTrue(assistant.leaks_internal('Your data: {"reps": 5}'))
        self.assertTrue(assistant.leaks_internal("Here is WORKOUT_CONTEXT for you"))
        self.assertTrue(assistant.leaks_internal("Example 1\nQ: how deep?"))
        self.assertFalse(assistant.leaks_internal(CLEAN))
        self.assertFalse(assistant.leaks_internal("Keep your knees in line with your toes; breathe out as you stand."))


class VisibleAnswerChainTests(unittest.TestCase):
    def setUp(self):
        main.limiter.reset()
        self.client = TestClient(main.app)

    def test_chat_answer_and_spoken_text_are_the_same_clean_text(self):
        fake = FakeGemini(FENCED, CLEAN)
        spoken = []

        def record(settings, text, language="en"):
            spoken.append(text)
            return b"mp3"

        with mock.patch.object(main, "settings", SETTINGS), \
             mock.patch.object(gemini.genai, "Client", return_value=fake), \
             mock.patch.object(voice, "synthesize", side_effect=record):
            r = self.client.post("/api/assistant/chat", json={"messages": [{"role": "user", "content": "How many reps are left?"}], "context": WORKOUT})
            self.assertEqual(r.status_code, 200, r.text)
            body = r.json()
            self.assertEqual(body["source"], "ai")
            self.assertEqual(body["text"], CLEAN)
            self.assertNotIn("json", body["text"])
            # The browser asks to speak exactly the visible text.
            s = self.client.post("/api/assistant/speak", json={"text": body["text"]})
        self.assertEqual(s.status_code, 200, s.text)
        self.assertEqual(spoken, [CLEAN])


if __name__ == "__main__":
    unittest.main()
