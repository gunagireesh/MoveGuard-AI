"""SMS providers.

- NoSms: nothing configured. Every send raises SmsNotConfigured, so callers can never report a send.
- MockSms: development and automated tests. Never sends anything; keeps an in-memory outbox and
  prints a clearly marked line to the server log. Results say "mock_not_sent".
- TwilioSms: real SMS through Twilio's Messages API. A 201 response means Twilio ACCEPTED the
  message (status "queued"), not that it was delivered. Not tested against a real account here.
"""
from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field

import httpx

from .phone import mask

log = logging.getLogger("moveguard.sms")


class SmsNotConfigured(Exception):
    pass


class SmsSendError(Exception):
    def __init__(self, message: str, transient: bool) -> None:
        super().__init__(message)
        self.transient = transient


@dataclass
class SmsResult:
    status: str  # accepted_by_provider | mock_not_sent
    provider: str
    provider_id: str | None = None


class NoSms:
    name = "none"

    def send(self, to: str, body: str) -> SmsResult:
        raise SmsNotConfigured("No SMS provider is configured on the server.")


@dataclass
class MockSms:
    name: str = "mock"
    outbox: list[dict] = field(default_factory=list)
    fail_numbers: set[str] = field(default_factory=set)
    transient_failures: dict[str, int] = field(default_factory=dict)

    def send(self, to: str, body: str) -> SmsResult:
        left = self.transient_failures.get(to, 0)
        if left > 0:
            self.transient_failures[to] = left - 1
            raise SmsSendError("Mock transient failure", transient=True)
        if to in self.fail_numbers:
            raise SmsSendError("Mock permanent failure", transient=False)
        self.outbox.append({"to": to, "body": body, "at": time.time()})
        log.warning("[MOCK SMS - NOT SENT] to %s: %s", mask(to), body)
        return SmsResult(status="mock_not_sent", provider="mock", provider_id=f"mock-{len(self.outbox)}")


@dataclass
class TwilioSms:
    sid: str
    token: str
    from_number: str = ""
    service_sid: str = ""
    name: str = "twilio"
    timeout_s: float = 10.0

    def send(self, to: str, body: str) -> SmsResult:
        data = {"To": to, "Body": body}
        if self.service_sid:
            data["MessagingServiceSid"] = self.service_sid
        else:
            data["From"] = self.from_number
        url = f"https://api.twilio.com/2010-04-01/Accounts/{self.sid}/Messages.json"
        try:
            r = httpx.post(url, data=data, auth=(self.sid, self.token), timeout=self.timeout_s)
        except httpx.HTTPError as e:
            raise SmsSendError(f"Network error talking to Twilio: {type(e).__name__}", transient=True) from e
        if r.status_code in (200, 201):
            return SmsResult(status="accepted_by_provider", provider="twilio", provider_id=r.json().get("sid"))
        transient = r.status_code == 429 or r.status_code >= 500
        try:
            detail = r.json().get("message", "")
        except ValueError:
            detail = ""
        raise SmsSendError(f"Twilio returned HTTP {r.status_code}. {detail}".strip(), transient=transient)


def make_provider(settings) -> NoSms | MockSms | TwilioSms:
    if settings.sms_provider == "mock":
        return MockSms()
    if settings.sms_provider == "twilio" and settings.sms_configured:
        return TwilioSms(settings.twilio_sid, settings.twilio_token, settings.twilio_from, settings.twilio_service_sid)
    return NoSms()


def send_with_retry(provider, to: str, body: str, attempts: int = 3, backoff_s: float = 1.0, sleep=None) -> tuple[SmsResult | None, int, str | None]:
    """Try up to `attempts` times, retrying only transient errors. Returns (result, tries, error)."""
    error: str | None = None
    for i in range(1, attempts + 1):
        try:
            return provider.send(to, body), i, None
        except SmsNotConfigured:
            raise
        except SmsSendError as e:
            error = str(e)
            log.warning("SMS attempt %d to %s failed: %s", i, mask(to), e)
            if not e.transient or i == attempts:
                return None, i, error
            (sleep or time.sleep)(backoff_s * (2 ** (i - 1)))
    return None, attempts, error
