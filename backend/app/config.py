"""Settings read from environment variables (and an optional backend/.env file).

Secrets are only ever read here, on the server. Nothing in this module is sent to the browser
except the yes/no capability flags in `public_status()`.
"""
from __future__ import annotations

import os
import secrets
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BACKEND_DIR / "data"


def load_dotenv(path: Path = BACKEND_DIR / ".env") -> None:
    """Minimal KEY=VALUE loader. Existing environment variables win."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


@dataclass(frozen=True)
class Settings:
    anthropic_configured: bool
    ai_model: str
    ai_effort: str
    sms_provider: str  # none | mock | twilio
    twilio_sid: str
    twilio_token: str
    twilio_from: str
    twilio_service_sid: str
    server_secret: bytes

    @property
    def sms_configured(self) -> bool:
        if self.sms_provider == "mock":
            return True
        if self.sms_provider == "twilio":
            return bool(self.twilio_sid and self.twilio_token and (self.twilio_from or self.twilio_service_sid))
        return False

    def public_status(self) -> dict:
        return {
            "ai": {"available": self.anthropic_configured, "provider": "anthropic" if self.anthropic_configured else None, "model": self.ai_model if self.anthropic_configured else None},
            "sms": {"available": self.sms_configured, "provider": self.sms_provider if self.sms_configured else None, "test_mode": self.sms_provider == "mock"},
        }


def _server_secret() -> bytes:
    configured = _env("MOVEGUARD_SERVER_SECRET")
    if configured:
        return configured.encode("utf-8")
    DATA_DIR.mkdir(exist_ok=True)
    path = DATA_DIR / "server_secret"
    if path.is_file():
        return path.read_bytes().strip()
    value = secrets.token_hex(32).encode("ascii")
    path.write_bytes(value)
    return value


def load_settings() -> Settings:
    load_dotenv()
    anthropic_configured = bool(_env("ANTHROPIC_API_KEY") or _env("ANTHROPIC_AUTH_TOKEN"))
    provider = _env("MOVEGUARD_SMS_PROVIDER", "none").lower()
    if provider not in {"none", "mock", "twilio"}:
        provider = "none"
    return Settings(
        anthropic_configured=anthropic_configured,
        ai_model=_env("MOVEGUARD_AI_MODEL", "claude-opus-5-5") or "claude-opus-5-5",
        ai_effort=_env("MOVEGUARD_AI_EFFORT", "low") or "low",
        sms_provider=provider,
        twilio_sid=_env("TWILIO_ACCOUNT_SID"),
        twilio_token=_env("TWILIO_AUTH_TOKEN"),
        twilio_from=_env("TWILIO_FROM_NUMBER"),
        twilio_service_sid=_env("TWILIO_MESSAGING_SERVICE_SID"),
        server_secret=_server_secret(),
    )
