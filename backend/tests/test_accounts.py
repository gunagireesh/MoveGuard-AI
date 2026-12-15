"""Sign-in checks, account deletion and language handling. Supabase is a fake HTTP transport: nothing leaves this computer."""
from __future__ import annotations

import os
import unittest
from dataclasses import replace
from types import SimpleNamespace
from unittest import mock

for _k in ("ANTHROPIC_API_KEY", "GEMINI_API_KEY", "ELEVENLABS_API_KEY", "ANTHROPIC_AUTH_TOKEN", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"):
    os.environ[_k] = ""
os.environ["MOVEGUARD_SMS_PROVIDER"] = "mock"
os.environ["MOVEGUARD_SERVER_SECRET"] = "test-secret-not-used-anywhere-else"

import httpx  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import assistant, main, sms, voice  # noqa: E402
from app.auth import SupabaseAuth  # noqa: E402
from app.verification import sign_token  # noqa: E402

ASHA = "00000000-0000-4000-8000-000000000001"
BALA = "00000000-0000-4000-8000-000000000002"
PHONE = "+919000000001"


class FakeSupabase:
    def __init__(self) -> None:
        self.calls: list[httpx.Request] = []
        self.status = 200

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.calls.append(request)
        if self.status != 200:
            return httpx.Response(self.status, json={})
        if request.method == "DELETE":
            return httpx.Response(200, json={})
        users = {"Bearer asha-token": ASHA, "Bearer bala-token": BALA}
        uid = users.get(request.headers["authorization"])
        return httpx.Response(200, json={"id": uid}) if uid else httpx.Response(403, json={})


class Accounts(unittest.TestCase):
    def setUp(self) -> None:
        main.limiter.reset()
        main.sms_provider = sms.MockSms()
        self.fake = FakeSupabase()
        self.use("sb_secret_x")
        self.client = TestClient(main.app)

    def use(self, secret: str) -> None:
        main.supabase = SupabaseAuth("https://example.test", "sb_publishable_x", secret, httpx.Client(transport=httpx.MockTransport(self.fake)))

    def tearDown(self) -> None:
        main.supabase = None

    def post(self, path: str, body: dict, token: str | None = "asha-token"):
        return self.client.post(path, json=body, headers={"Authorization": f"Bearer {token}"} if token else {})

    def test_protected_endpoints_need_a_valid_token(self):
        calls = {
            "/api/assistant/chat": {"messages": [{"role": "user", "content": "hi"}]},
            "/api/assistant/speak": {"text": "hi"},
            "/api/contacts/verify/start": {"phone": PHONE},
            "/api/contacts/verify/check": {"phone": PHONE, "code": "123456"},
            "/api/account/delete": {"confirm": "DELETE"},
        }
        for path, body in calls.items():
            for token in (None, "wrong", "x" * 9000):
                self.assertEqual(self.post(path, body, token).status_code, 401, path)
            self.assertNotIn(self.post(path, body).status_code, (401, 403), path)

    def test_service_down_is_not_treated_as_signed_in(self):
        self.fake.status = 500
        self.assertEqual(self.post("/api/assistant/chat", {"messages": [{"role": "user", "content": "hi"}]}).status_code, 503)

    def test_token_is_cached_briefly(self):
        for _ in range(3):
            self.post("/api/assistant/speak", {"text": "hi"})
        self.assertEqual(len(self.fake.calls), 1)

    def test_delete_uses_the_token_owner_never_a_submitted_id(self):
        r = self.post("/api/account/delete", {"confirm": "DELETE", "user_id": BALA, "id": BALA})
        self.assertEqual(r.json(), {"deleted": True})
        sent = [c for c in self.fake.calls if c.method == "DELETE"]
        self.assertEqual([str(c.url) for c in sent], [f"https://example.test/auth/v1/admin/users/{ASHA}"])
        self.assertEqual(sent[0].headers["apikey"], "sb_secret_x")

    def test_delete_needs_confirmation_and_server_key(self):
        self.assertEqual(self.post("/api/account/delete", {}).status_code, 422)
        self.use("")
        self.assertEqual(self.post("/api/account/delete", {"confirm": "DELETE"}).status_code, 503)

    def test_sos_works_without_sign_in_but_needs_a_verified_contact(self):
        body = {"phone": PHONE, "token": sign_token(main.settings.server_secret, PHONE), "reason": "manual_sos", "event_time": "14 Dec 2026, 15:03"}
        self.assertEqual(self.post("/api/emergency/notify", body, None).json()["status"], "mock_not_sent")
        self.assertEqual(self.post("/api/emergency/notify", {**body, "token": "forged.token"}, None).status_code, 403)

    def test_discomfort_message_makes_no_medical_claim(self):
        body = {"phone": PHONE, "token": sign_token(main.settings.server_secret, PHONE), "user_name": "Asha", "reason": "discomfort_report", "event_time": "14 Dec 2026, 15:03"}
        text = self.post("/api/emergency/notify", body).json()["message_text"]
        self.assertIn("Asha reported discomfort during exercise", text)
        self.assertIn("not a confirmed injury", text)

    def test_status_never_contains_keys(self):
        s = replace(main.settings, supabase_url="https://example.test", supabase_publishable_key="sb_publishable_x", supabase_secret_key="sb_secret_x")
        self.assertTrue(s.public_status()["accounts"]["can_delete"])
        self.assertNotIn("sb_", str(s.public_status()))
        self.assertNotIn("sb_secret_x", repr(s))


class Languages(unittest.TestCase):
    def setUp(self) -> None:
        main.limiter.reset()
        main.supabase = None
        self.client = TestClient(main.app)

    def test_symptoms_in_every_language_get_the_fixed_message(self):
        for lang, text in {"en": "my knee hurts", "ta": "முழங்கால் வலிக்கிறது", "hi": "मुझे चक्कर आ रहा है", "te": "నాకు మోకాలి నొప్పి ఉంది"}.items():
            r = self.client.post("/api/assistant/chat", json={"messages": [{"role": "user", "content": text}], "language": lang}).json()
            self.assertEqual((r["source"], r["text"]), ("safety", assistant.SAFETY_MESSAGES[lang]))
            self.assertIn("112", r["text"])

    def test_ordinary_questions_are_not_flagged(self):
        for text in ("ஸ்குவாட் எப்படி செய்வது?", "स्क्वाट कैसे करें?", "స్క్వాట్ ఎలా చేయాలి?"):
            self.assertFalse(assistant.has_red_flag(text), text)

    def test_unknown_language_is_refused(self):
        self.assertEqual(self.client.post("/api/assistant/speak", json={"text": "hi", "language": "xx"}).status_code, 422)

    def test_prompt_names_the_language(self):
        self.assertIn("simple, everyday Tamil", assistant.system_prompt("ta"))
        self.assertEqual(assistant.system_prompt("en"), assistant.SYSTEM_PROMPT)

    def test_telugu_uses_its_own_voice_model(self):
        voice.clear_cache()
        used = []
        client = SimpleNamespace(post=lambda url, **k: used.append(k["json"]["model_id"]) or httpx.Response(200, content=b"x", headers={"content-type": "audio/mpeg"}))
        s = replace(main.settings, elevenlabs_api_key="k", elevenlabs_voice_id="v")
        with mock.patch.object(voice, "log"):
            for lang in ("en", "ta", "hi", "te"):
                voice.synthesize(s, "hello", client, lang)
        self.assertEqual(used, ["eleven_flash_v2_5", "eleven_v3"])  # same text and model = cached
        voice.clear_cache()


if __name__ == "__main__":
    unittest.main()
