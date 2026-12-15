"""Backend tests. No real SMS or AI calls: the SMS provider is the mock, Claude is a fake client.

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

from app import assistant, main, sms  # noqa: E402
from app.emergency_message import build_message  # noqa: E402
from app.phone import is_e164, mask, normalize  # noqa: E402
from app.verification import CodeStore, sign_token, verify_token  # noqa: E402

TEST_PHONE = "+919000000001"  # test number; the mock provider never sends anything


class Base(unittest.TestCase):
    def setUp(self) -> None:
        main.limiter.reset()
        main.sms_provider = sms.MockSms()
        main.codes = CodeStore()
        self.client = TestClient(main.app)
        self.sleep = mock.patch("app.sms.time.sleep", lambda s: None)
        self.sleep.start()

    def tearDown(self) -> None:
        self.sleep.stop()

    def verify(self, phone: str = TEST_PHONE) -> str:
        r = self.client.post("/api/contacts/verify/start", json={"phone": phone, "user_name": "Test User"})
        self.assertEqual(r.status_code, 200, r.text)
        body = main.sms_provider.outbox[-1]["body"]
        code = body.split("this code: ")[1][:6]
        r = self.client.post("/api/contacts/verify/check", json={"phone": phone, "code": code})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["token"]


class PhoneTests(unittest.TestCase):
    def test_india(self):
        self.assertEqual(normalize("+91", "98765 43210"), "+919876543210")
        self.assertEqual(normalize("91", "09876543210"), "+919876543210")
        self.assertIsNone(normalize("+91", "12345"))
        self.assertIsNone(normalize("+91", "5876543210"))  # Indian mobiles start 6-9
        self.assertIsNone(normalize("+91", "98765abc10"))

    def test_other(self):
        self.assertEqual(normalize("+44", "7700 900123"), "+447700900123")
        self.assertIsNone(normalize("+0", "7700900123"))
        self.assertIsNone(normalize("+44", "12"))
        self.assertTrue(is_e164("+919876543210"))
        self.assertFalse(is_e164("919876543210"))
        self.assertEqual(mask("+919876543210"), "+91********10")


class AssistantTests(Base):
    def test_health_reports_capabilities(self):
        r = self.client.get("/api/health").json()
        self.assertFalse(r["ai"]["available"])
        self.assertTrue(r["sms"]["test_mode"])

    def test_not_configured_returns_503(self):
        r = self.client.post("/api/assistant/chat", json={"messages": [{"role": "user", "content": "How do I squat?"}]})
        self.assertEqual(r.status_code, 503)
        self.assertEqual(r.json()["code"], "ai_not_configured")

    def test_red_flag_returns_safety_message_without_ai(self):
        for text in ["My knee hurts", "I feel dizzy", "I have chest pain", "I can't breathe properly", "sharp pain in my back"]:
            r = self.client.post("/api/assistant/chat", json={"messages": [{"role": "user", "content": text}]})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json()["source"], "safety", text)
            self.assertIn("stop exercising", r.json()["text"])

    def test_no_false_red_flag(self):
        for text in ["How many reps should I do?", "Explain the squat", "What is a good warm-up?", "Should I keep my chest up?", "How should I breathe during squats?"]:
            self.assertFalse(assistant.has_red_flag(text), text)

    def test_context_goes_into_last_user_turn(self):
        msgs = assistant.build_messages([{"role": "assistant", "content": "hi"}, {"role": "user", "content": "How am I doing?"}], {"reps": 8})
        self.assertEqual(msgs[0]["role"], "user")
        self.assertIn("WORKOUT_CONTEXT", msgs[-1]["content"])
        self.assertIn('"reps": 8', msgs[-1]["content"])

    def test_configured_provider_with_fake_client(self):
        captured = {}

        class FakeMessages:
            def create(self, **kw):
                captured.update(kw)
                return SimpleNamespace(stop_reason="end_turn", model=kw["model"], content=[SimpleNamespace(type="text", text="You have done 8 of 12 reps.")])

        fake = SimpleNamespace(beta=SimpleNamespace(messages=FakeMessages()))
        with mock.patch.object(main, "settings", replace(main.settings, anthropic_configured=True)), \
             mock.patch.object(assistant, "anthropic", wraps=assistant.anthropic) as anth:
            anth.Anthropic.return_value = fake
            r = self.client.post("/api/assistant/chat", json={"messages": [{"role": "user", "content": "How many reps left?"}], "context": {"reps": 8, "targetReps": 12}})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["source"], "ai")
        self.assertEqual(captured["model"], "claude-opus-5-5")
        self.assertIn("not a doctor", captured["system"])
        self.assertIn('"targetReps": 12', captured["messages"][-1]["content"])

    def test_refusal_is_reported_as_unavailable(self):
        fake = SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(create=lambda **kw: SimpleNamespace(stop_reason="refusal", content=[]))))
        with self.assertRaises(assistant.AssistantUnavailable):
            assistant.ask_claude(main.settings, [{"role": "user", "content": "hi"}], None, client=fake)


class VerificationTests(Base):
    def test_flow_and_token(self):
        token = self.verify()
        self.assertTrue(verify_token(main.settings.server_secret, token, TEST_PHONE))
        self.assertFalse(verify_token(main.settings.server_secret, token, "+919000000002"))
        self.assertFalse(verify_token(b"other", token, TEST_PHONE))

    def test_wrong_code(self):
        self.client.post("/api/contacts/verify/start", json={"phone": TEST_PHONE})
        r = self.client.post("/api/contacts/verify/check", json={"phone": TEST_PHONE, "code": "000000"})
        # (1 in a million chance the real code is 000000)
        self.assertEqual(r.status_code, 400)

    def test_invalid_phone_rejected(self):
        for bad in ["12345", "919876543210", "+91abc", ""]:
            r = self.client.post("/api/contacts/verify/start", json={"phone": bad})
            self.assertEqual(r.status_code, 422, bad)

    def test_code_expiry(self):
        store = CodeStore()
        code = store.issue(TEST_PHONE, now=0)
        self.assertEqual(store.check(TEST_PHONE, code, now=601), "expired")

    def test_attempt_limit(self):
        store = CodeStore()
        code = store.issue(TEST_PHONE, now=0)
        wrong = "000000" if code != "000000" else "111111"
        for _ in range(5):
            self.assertEqual(store.check(TEST_PHONE, wrong, now=1), "invalid")
        self.assertEqual(store.check(TEST_PHONE, code, now=1), "too_many")

    def test_sms_not_configured(self):
        with mock.patch.object(main, "settings", replace(main.settings, sms_provider="none")):
            r = self.client.post("/api/contacts/verify/start", json={"phone": TEST_PHONE})
        self.assertEqual(r.status_code, 503)


class NotifyTests(Base):
    def payload(self, token: str, **kw) -> dict:
        p = {"phone": TEST_PHONE, "token": token, "user_name": "Test User", "reason": "manual_sos", "event_time": "14 Dec 2026, 15:03 (UTC+05:30)"}
        p.update(kw)
        return p

    def test_mock_notify_records_but_never_sends(self):
        token = self.verify()
        r = self.client.post("/api/emergency/notify", json=self.payload(token))
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["status"], "mock_not_sent")
        text = main.sms_provider.outbox[-1]["body"]
        self.assertIn("Automated MoveGuard AI alert", text)
        self.assertIn("Test User", text)
        self.assertIn("not a confirmed injury", text)
        self.assertNotIn("maps.google", text)

    def test_location_only_when_given(self):
        token = self.verify()
        r = self.client.post("/api/emergency/notify", json=self.payload(token, location={"lat": 13.0827, "lng": 80.2707}))
        self.assertTrue(r.json()["location_included"])
        self.assertIn("https://maps.google.com/?q=13.08270,80.27070", main.sms_provider.outbox[-1]["body"])

    def test_unverified_contact_rejected(self):
        r = self.client.post("/api/emergency/notify", json=self.payload("forged.token"))
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.json()["status"], "unverified")

    def test_permanent_failure_reported(self):
        token = self.verify()
        main.sms_provider.fail_numbers.add(TEST_PHONE)
        r = self.client.post("/api/emergency/notify", json=self.payload(token))
        self.assertEqual(r.status_code, 502)
        self.assertEqual(r.json()["status"], "failed")
        self.assertEqual(r.json()["attempts"], 1)

    def test_transient_failure_retried(self):
        token = self.verify()
        main.sms_provider.transient_failures[TEST_PHONE] = 2
        r = self.client.post("/api/emergency/notify", json=self.payload(token))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["attempts"], 3)

    def test_rate_limit(self):
        token = self.verify()
        codes = [self.client.post("/api/emergency/notify", json=self.payload(token)).status_code for _ in range(4)]
        self.assertEqual(codes, [200, 200, 200, 429])

    def test_free_text_rejected(self):
        token = self.verify()
        r = self.client.post("/api/emergency/notify", json=self.payload(token, user_name="<script>http://evil</script>"))
        self.assertEqual(r.status_code, 422)
        r = self.client.post("/api/emergency/notify", json=self.payload(token, reason="custom"))
        self.assertEqual(r.status_code, 422)

    def test_message_reasons(self):
        self.assertIn("SOS", build_message("A", "manual_sos", "now"))
        self.assertIn("did not respond", build_message("A", "no_response", "now"))


if __name__ == "__main__":
    unittest.main()
