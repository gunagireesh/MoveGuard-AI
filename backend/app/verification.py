"""One-time codes that confirm an emergency contact's number, and signed "verified" tokens.

The code is sent to the contact's phone, so a successful check also shows the contact agreed
to be listed. Codes are stored only as salted hashes, in memory, for 10 minutes.
The token proves to this server later (at alert time) that the number was verified; the
server keeps no list of contacts.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import threading
import time
from dataclasses import dataclass

CODE_TTL_S = 600
MAX_ATTEMPTS = 5
TOKEN_VERSION = "v1"


@dataclass
class _Pending:
    salt: bytes
    digest: bytes
    expires: float
    attempts: int = 0


class CodeStore:
    def __init__(self) -> None:
        self._pending: dict[str, _Pending] = {}
        self._lock = threading.Lock()

    @staticmethod
    def _hash(salt: bytes, code: str) -> bytes:
        return hashlib.sha256(salt + code.encode("ascii")).digest()

    def issue(self, phone: str, now: float | None = None) -> str:
        now = time.time() if now is None else now
        code = f"{secrets.randbelow(1_000_000):06d}"
        salt = secrets.token_bytes(16)
        with self._lock:
            self._pending[phone] = _Pending(salt, self._hash(salt, code), now + CODE_TTL_S)
        return code

    def check(self, phone: str, code: str, now: float | None = None) -> str:
        """Returns ok | expired | invalid | too_many | none."""
        now = time.time() if now is None else now
        with self._lock:
            p = self._pending.get(phone)
            if p is None:
                return "none"
            if now > p.expires:
                del self._pending[phone]
                return "expired"
            if p.attempts >= MAX_ATTEMPTS:
                del self._pending[phone]
                return "too_many"
            p.attempts += 1
            if hmac.compare_digest(p.digest, self._hash(p.salt, (code or "").strip())):
                del self._pending[phone]
                return "ok"
            return "invalid"


def sign_token(secret: bytes, phone: str, issued_at: int | None = None) -> str:
    issued_at = int(time.time()) if issued_at is None else issued_at
    payload = f"{TOKEN_VERSION}|{phone}|{issued_at}"
    mac = hmac.new(secret, payload.encode("utf-8"), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(payload.encode("utf-8")).decode("ascii") + "." + base64.urlsafe_b64encode(mac).decode("ascii")


def verify_token(secret: bytes, token: str, phone: str) -> bool:
    try:
        p64, m64 = (token or "").split(".", 1)
        payload = base64.urlsafe_b64decode(p64.encode("ascii")).decode("utf-8")
        mac = base64.urlsafe_b64decode(m64.encode("ascii"))
    except (ValueError, UnicodeDecodeError):
        return False
    expected = hmac.new(secret, payload.encode("utf-8"), hashlib.sha256).digest()
    if not hmac.compare_digest(mac, expected):
        return False
    parts = payload.split("|")
    return len(parts) == 3 and parts[0] == TOKEN_VERSION and parts[1] == phone
