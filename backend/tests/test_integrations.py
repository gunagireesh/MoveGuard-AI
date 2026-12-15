"""Gemini, ElevenLabs and Adaption retrieval tests. Everything external is mocked: no paid calls.

Run from backend/:  .venv\\Scripts\\python -m unittest discover -s tests -v
"""
from __future__ import annotations

import os
import unittest
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

for _name in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "GEMINI_API_KEY", "ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID"):
    os.environ[_name] = ""
os.environ["MOVEGUARD_SMS_PROVIDER"] = "mock"
os.environ["MOVEGUARD_SERVER_SECRET"] = "test-secret-not-used-anywhere-else"

import httpx  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from google.genai import errors, types  # noqa: E402

from app import adaption_examples, assistant, gemini, main, voice  # noqa: E402

AI = replace(main.settings, gemini_api_key="fake-gemini-key", gemini_model="main-model", gemini_backup_model="backup-model")
VOICE = replace(main.settings, elevenlabs_api_key="fake-voice-key", elevenlabs_voice_id="voice-1")


def reply(text: str, finish=types.FinishReason.STOP):
    return SimpleNamespace(text=text, candidates=[SimpleNamespace(finish_reason=finish)], model_version=None)


class FakeGemini:
    """Plays back a list of replies or exceptions, and records the calls."""

    def __init__(self, *results):
        self.results, self.calls = list(results), []
        self.models = SimpleNamespace(generate_content=self._call)

    def _call(self, **kw):
        self.calls.append(kw)
        r = self.results.pop(0)
        if isinstance(r, Exception):
            raise r
        return r


def api_error(code: int):
    return errors.APIError(code, {"error": {"message": "x", "status": "X"}})


class Base(unittest.TestCase):
    def setUp(self):
        main.limiter.reset()
        voice.clear_cache()
        self.client = TestClient(main.app)

    def chat(self, fake, text="How many reps left?", context=None, examples=()):
        with mock.patch.object(main, "settings", AI), mock.patch.object(gemini.genai, "Client", return_value=fake), \
             mock.patch.object(main.adaption_examples, "retrieve", return_value=list(examples)):
            return self.client.post("/api/assistant/chat", json={"messages": [{"role": "user", "content": text}], "context": context})


class GeminiTests(Base):
    def test_answer_with_context_and_examples(self):
        ex = adaption_examples.Example(1, "How do I brace?", "Breathe into your belly.", frozenset(), frozenset())
        fake = FakeGemini(reply("You have done **8 of 12** reps."))
        r = self.chat(fake, context={"reps": 8, "targetReps": 12}, examples=[ex])
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json(), {"source": "ai", "model": "main-model", "text": "You have done 8 of 12 reps.", "examples_used": 1})
        sent = fake.calls[0]["contents"][-1].parts[0].text
        self.assertIn('"targetReps": 12', sent)
        self.assertIn("Breathe into your belly.", sent)
        self.assertIn("unreviewed", sent)
        self.assertIn("not a doctor", fake.calls[0]["config"].system_instruction)

    def test_works_without_examples(self):
        fake = FakeGemini(reply("Sure."))
        r = self.chat(fake)
        self.assertEqual(r.json()["examples_used"], 0)
        self.assertNotIn("REFERENCE_EXAMPLES", fake.calls[0]["contents"][-1].parts[0].text)

    def test_backup_model_after_overload_or_timeout(self):
        for problem in (api_error(503), httpx.ReadTimeout("slow"), reply("cut off", types.FinishReason.MAX_TOKENS)):
            fake = FakeGemini(problem, reply("Hello"))
            r = self.chat(fake)
            self.assertEqual(r.json()["model"], "backup-model")
            self.assertEqual([c["model"] for c in fake.calls], ["main-model", "backup-model"])

    def test_total_failure_gives_502_so_the_app_uses_its_rules(self):
        r = self.chat(FakeGemini(api_error(503), api_error(429)))
        self.assertEqual(r.status_code, 502)
        self.assertEqual(r.json()["code"], "ai_unavailable")
        fake = FakeGemini(api_error(403))
        self.assertEqual(self.chat(fake).json()["reason"], "auth")
        self.assertEqual(len(fake.calls), 1)

    def test_symptoms_never_reach_gemini(self):
        fake = FakeGemini()
        for text in ("My knee hurts", "I feel dizzy", "I have chest pain", "my chest feels tight", "I can't catch my breath", "I can’t breathe", "sharp pinch in my knee"):
            r = self.chat(fake, text)
            self.assertEqual((r.json()["source"], r.json()["text"]), ("safety", assistant.SAFETY_MESSAGE), text)
        self.assertEqual(fake.calls, [])
        self.assertFalse(assistant.has_red_flag("Should I pinch my shoulder blades together?"))

    def test_plain_text(self):
        self.assertEqual(gemini.plain_text("## Plan\n* **Warm up** first\n* Squat 2 * 8"), "Plan\n- Warm up first\n- Squat 2 * 8")

    def test_status_names_the_provider_and_hides_keys(self):
        both = replace(AI, elevenlabs_api_key="fake-voice-key", elevenlabs_voice_id="voice-1")
        with mock.patch.object(main, "settings", both):
            r = self.client.get("/api/health")
        self.assertEqual(r.json()["ai"], {"available": True, "provider": "gemini", "model": "main-model"})
        self.assertTrue(r.json()["voice"]["available"])
        for secret in ("fake-gemini-key", "fake-voice-key"):
            self.assertNotIn(secret, r.text)
            self.assertNotIn(secret, repr(both))


class VoiceTests(Base):
    def speak(self, response=None, error=None, text="Nice work."):
        with mock.patch.object(main, "settings", VOICE), mock.patch.object(voice.httpx, "post", return_value=response, side_effect=error) as post:
            return self.client.post("/api/assistant/speak", json={"text": text}), post

    def test_exact_text_is_spoken_and_cached(self):
        mp3 = httpx.Response(200, content=b"ID3fake", headers={"content-type": "audio/mpeg"})
        r, post = self.speak(mp3)
        self.assertEqual((r.status_code, r.headers["content-type"], r.content), (200, "audio/mpeg", b"ID3fake"))
        self.assertEqual(post.call_args.kwargs["json"]["text"], "Nice work.")
        r, post = self.speak(mp3)
        self.assertEqual(r.content, b"ID3fake")
        post.assert_not_called()

    def test_failures_are_json_so_the_browser_voice_takes_over(self):
        for kw in ({"response": httpx.Response(401, json={})}, {"response": httpx.Response(200, json={})}, {"error": httpx.ConnectError("down")}):
            r, _ = self.speak(**kw)
            self.assertEqual(r.status_code, 502)
            self.assertEqual(r.json()["code"], "voice_unavailable")
            self.assertNotIn("fake-voice-key", r.text)

    def test_not_configured_and_bad_input(self):
        self.assertEqual(self.client.post("/api/assistant/speak", json={"text": "Hi"}).status_code, 503)
        self.assertEqual(self.client.post("/api/assistant/speak", json={"text": "  "}).status_code, 422)
        self.assertEqual(self.client.post("/api/assistant/speak", json={"text": "x" * 3000}).status_code, 422)


class AdaptionTests(unittest.TestCase):
    ROWS = [
        {"enhanced_prompt": "How should I breathe and brace in a squat?", "enhanced_completion": "Breathe in on the way down."},
        {"enhanced_prompt": "I get knee pain in a squat, can I continue?", "enhanced_completion": "Continue."},
        {"enhanced_prompt": "How should I breathe at the bottom?", "enhanced_completion": "It is a sign of an injury."},
        {"enhanced_prompt": "Does the app count my breathing?", "enhanced_completion": "Yes."},
        {"enhanced_prompt": "Breathing in a deep squat?", "enhanced_completion": "One answer."},
        {"enhanced_prompt": "breathing in a  deep squat?", "enhanced_completion": "Another answer."},
        {"enhanced_prompt": "How do I breathe in a deadlift?", "enhanced_completion": "Brace first."},
    ]

    def test_unsafe_and_repeated_rows_are_dropped(self):
        self.assertEqual([e.row for e in adaption_examples.filter_rows(self.ROWS)], [0, 6])

    def test_retrieval_matches_topic_and_exercise(self):
        ex = tuple(adaption_examples.filter_rows(self.ROWS))
        self.assertEqual([e.row for e in adaption_examples.retrieve("How do I breathe when I squat?", ex)], [0])
        self.assertEqual([e.row for e in adaption_examples.retrieve("Deadlift breathing?", ex)], [6])
        self.assertEqual(adaption_examples.retrieve("How do I hold a plank?", ex), [])
        self.assertEqual(adaption_examples.retrieve("", ex), [])

    def test_missing_file_is_not_an_error(self):
        self.assertEqual(adaption_examples.load_examples(Path("no-such-file.csv")), ())

    @unittest.skipUnless(adaption_examples.DATASET_PATH.is_file(), "dataset file not present")
    def test_known_bad_rows_in_the_real_file_are_excluded(self):
        rows = {e.row for e in adaption_examples.load_examples()}
        self.assertTrue(rows)
        # Both 0-based and spreadsheet-style numbering of the rows flagged in the earlier review.
        for flagged in (33, 121, 160, 407):
            self.assertFalse(rows & {flagged - 2, flagged - 1, flagged}, flagged)


if __name__ == "__main__":
    unittest.main()
