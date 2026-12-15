"""MoveGuard AI backend (FastAPI).

Run from backend/:  .venv\\Scripts\\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
The Vite dev server proxies /api to it, so the browser talks to the same origin.
"""
from __future__ import annotations

import logging
import re
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field, field_validator

from . import adaption_examples, gemini, voice
from . import assistant as assistant_mod
from .auth import AuthServiceDown, SupabaseAuth, User, current_user
from .config import load_settings
from .emergency_message import build_message
from .phone import is_e164, mask
from .ratelimit import RateLimiter
from .sms import SmsNotConfigured, make_provider, send_with_retry
from .verification import CodeStore, sign_token, verify_token

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("moveguard")

settings = load_settings()
sms_provider = make_provider(settings)
codes = CodeStore()
limiter = RateLimiter()
supabase = SupabaseAuth(settings.supabase_url, settings.supabase_publishable_key, settings.supabase_secret_key) if settings.accounts_configured else None

Language = Literal["en", "ta", "hi", "te"]

app = FastAPI(title="MoveGuard AI backend", version="0.1.0", docs_url=None, redoc_url=None)

NAME_RE = re.compile(r"^[\w .,'\-]{0,40}$", re.UNICODE)
TIME_RE = re.compile(r"^[\w :,+\-/.()]{4,48}$", re.UNICODE)


def _client_key(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _caller(request: Request) -> str:
    """Checks the sign-in (when accounts are set up) and returns the key used for rate limits."""
    # Limit by address first, so repeated bad tokens cannot flood Supabase Auth.
    _limit(f"auth-ip:{_client_key(request)}", 120, 60)
    user = current_user(supabase, request)
    return f"user:{user.id}" if user else f"ip:{_client_key(request)}"


def _limit(key: str, limit: int, window_s: float) -> None:
    if not limiter.allow(key, limit, window_s):
        raise HTTPException(status_code=429, detail={"code": "rate_limited", "message": "Too many requests. Please wait a moment."})


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, **settings.public_status()}


# ---------------------------------------------------------------- AI assistant

class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=40)
    context: dict | None = None
    language: Language = "en"


@app.post("/api/assistant/chat")
def assistant_chat(body: ChatRequest, request: Request):
    _limit(f"chat:{_caller(request)}", 20, 60)
    last = body.messages[-1]
    if last.role != "user":
        raise HTTPException(status_code=422, detail={"code": "bad_request", "message": "Last message must be from the user."})
    if assistant_mod.has_red_flag(last.content):
        return {"source": "safety", "model": None, "text": assistant_mod.SAFETY_MESSAGES[body.language]}
    if settings.ai_provider is None:
        return JSONResponse(status_code=503, content={"code": "ai_not_configured", "message": "No AI provider is configured on the server."})
    try:
        messages = [m.model_dump() for m in body.messages]
        if settings.ai_provider == "gemini":
            return gemini.ask_gemini(settings, messages, body.context, adaption_examples.retrieve(last.content), language=body.language)
        return assistant_mod.ask_claude(settings, messages, body.context, language=body.language)
    except assistant_mod.AssistantUnavailable as e:
        return JSONResponse(status_code=502, content={"code": "ai_unavailable", "reason": str(e), "message": "The AI service did not answer."})


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=voice.MAX_CHARS)
    language: Language = "en"


@app.post("/api/assistant/speak")
def assistant_speak(body: SpeakRequest, request: Request):
    """Speak an assistant answer. Any failure is a JSON error, and the browser then uses its own voice."""
    _limit(f"speak:{_caller(request)}", 12, 60)
    if not body.text.strip():
        raise HTTPException(status_code=422, detail={"code": "bad_request", "message": "Nothing to speak."})
    if not settings.voice_configured:
        return JSONResponse(status_code=503, content={"code": "voice_not_configured", "message": "AI voice is not configured on the server."})
    try:
        audio = voice.synthesize(settings, body.text, language=body.language)
    except voice.VoiceUnavailable as e:
        return JSONResponse(status_code=502, content={"code": "voice_unavailable", "reason": str(e), "message": "The voice service did not answer."})
    return Response(content=audio, media_type="audio/mpeg", headers={"Cache-Control": "no-store"})


# ---------------------------------------------------------------- contact verification

class VerifyStart(BaseModel):
    phone: str
    user_name: str = Field(default="", max_length=40)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        if not is_e164(v):
            raise ValueError("phone must be in E.164 form, e.g. +919876543210")
        return v

    @field_validator("user_name")
    @classmethod
    def _name(cls, v: str) -> str:
        if not NAME_RE.match(v):
            raise ValueError("invalid name")
        return v.strip()


class VerifyCheck(BaseModel):
    phone: str
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        if not is_e164(v):
            raise ValueError("invalid phone")
        return v


@app.post("/api/contacts/verify/start")
def verify_start(body: VerifyStart, request: Request):
    if not settings.sms_configured:
        return JSONResponse(status_code=503, content={"code": "sms_not_configured", "message": "SMS verification is not set up on this server."})
    _limit(f"vstart-user:{_caller(request)}", 5, 3600)
    _limit(f"vstart-ip:{_client_key(request)}", 5, 3600)
    _limit(f"vstart-phone:{body.phone}", 3, 3600)
    code = codes.issue(body.phone)
    who = body.user_name or "A MoveGuard AI user"
    text = (
        f"MoveGuard AI: {who} wants to add you as their emergency contact. If you agree, give them this code: {code}. "
        "It expires in 10 minutes. If you don't know them, ignore this message."
    )
    result, tries, error = send_with_retry(sms_provider, body.phone, text, attempts=2)
    log.info("Verification code to %s: %s after %d attempt(s)", mask(body.phone), result.status if result else "failed", tries)
    if result is None:
        return JSONResponse(status_code=502, content={"code": "sms_failed", "message": "The code could not be sent.", "error": error})
    return {"status": result.status, "test_mode": result.status == "mock_not_sent"}


@app.post("/api/contacts/verify/check")
def verify_check(body: VerifyCheck, request: Request):
    _limit(f"vcheck-user:{_caller(request)}", 20, 3600)
    _limit(f"vcheck-ip:{_client_key(request)}", 20, 3600)
    outcome = codes.check(body.phone, body.code)
    if outcome != "ok":
        msg = {
            "invalid": "That code is not correct.",
            "expired": "That code has expired. Send a new one.",
            "too_many": "Too many wrong attempts. Send a new code.",
            "none": "No code was requested for this number, or it was already used.",
        }[outcome]
        return JSONResponse(status_code=400, content={"code": f"code_{outcome}", "message": msg})
    return {"verified": True, "token": sign_token(settings.server_secret, body.phone)}


# ---------------------------------------------------------------- emergency notification

class Location(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0)


class NotifyRequest(BaseModel):
    phone: str
    token: str = Field(max_length=400)
    user_name: str = Field(default="", max_length=40)
    reason: Literal["manual_sos", "user_requested_help", "no_response", "discomfort_report"]
    event_time: str = Field(max_length=48)
    location: Location | None = None

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        if not is_e164(v):
            raise ValueError("invalid phone")
        return v

    @field_validator("user_name")
    @classmethod
    def _name(cls, v: str) -> str:
        if not NAME_RE.match(v):
            raise ValueError("invalid name")
        return v.strip()

    @field_validator("event_time")
    @classmethod
    def _time(cls, v: str) -> str:
        if not TIME_RE.match(v):
            raise ValueError("invalid event time")
        return v


@app.post("/api/emergency/notify")
def emergency_notify(body: NotifyRequest, request: Request):
    """Works without a sign-in on purpose: an expired session must never block an SOS.
    The signed contact token still proves that this number was verified with this server."""
    if not settings.sms_configured:
        return JSONResponse(status_code=503, content={"status": "not_configured", "message": "Automatic SMS is not set up on this server."})
    if not verify_token(settings.server_secret, body.token, body.phone):
        return JSONResponse(status_code=403, content={"status": "unverified", "message": "This contact's number has not been verified with this server."})
    _limit(f"notify-phone:{body.phone}", 3, 600)
    _limit(f"notify-ip:{_client_key(request)}", 6, 600)
    loc = body.location
    text = build_message(body.user_name, body.reason, body.event_time, loc.lat if loc else None, loc.lng if loc else None)
    try:
        result, tries, error = send_with_retry(sms_provider, body.phone, text, attempts=3)
    except SmsNotConfigured:
        return JSONResponse(status_code=503, content={"status": "not_configured", "message": "Automatic SMS is not set up on this server."})
    log.info("Emergency SMS to %s (%s): %s after %d attempt(s)", mask(body.phone), body.reason, result.status if result else "failed", tries)
    if result is None:
        return JSONResponse(status_code=502, content={"status": "failed", "attempts": tries, "message": "The alert could not be sent.", "error": error})
    return {"status": result.status, "attempts": tries, "provider": result.provider, "provider_id": result.provider_id, "message_text": text, "location_included": loc is not None}


# ---------------------------------------------------------------- account

class DeleteAccount(BaseModel):
    confirm: Literal["DELETE"]


@app.post("/api/account/delete")
def delete_account(body: DeleteAccount, request: Request):
    """Permanently deletes the signed-in user's own account. The id comes from the checked token only."""
    if supabase is None:
        return JSONResponse(status_code=503, content={"code": "accounts_not_configured", "message": "Accounts are not set up on this server."})
    caller = _caller(request)
    _limit(f"delete:{caller}", 3, 3600)
    if not supabase.can_delete:
        return JSONResponse(status_code=503, content={"code": "delete_not_configured", "message": "Account deletion is not set up on this server."})
    try:
        ok = supabase.delete_user(User(caller.removeprefix("user:")))
    except AuthServiceDown:
        ok = False
    if not ok:
        return JSONResponse(status_code=502, content={"code": "delete_failed", "message": "The account could not be deleted. Nothing was changed."})
    log.info("An account was deleted at its owner's request")
    return {"deleted": True}
