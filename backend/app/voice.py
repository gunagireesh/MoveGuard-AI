"""ElevenLabs text-to-speech. The API key stays on the server; the browser only receives MP3 audio."""
from __future__ import annotations

import hashlib
import logging
import threading
from collections import OrderedDict

import httpx

log = logging.getLogger("moveguard.voice")

API_URL = "https://api.elevenlabs.io/v1/text-to-speech"
OUTPUT_FORMAT = "mp3_44100_128"
MAX_CHARS = 2500
_CACHE_ITEMS = 32

_cache: OrderedDict[str, bytes] = OrderedDict()
_lock = threading.Lock()


class VoiceUnavailable(Exception):
    pass


def clear_cache() -> None:
    with _lock:
        _cache.clear()


def synthesize(settings, text: str, client: httpx.Client | None = None, language: str = "en") -> bytes:
    """Return MP3 audio of exactly `text`. Repeats come from a small in-memory cache, so they cost no credits."""
    model = settings.elevenlabs_telugu_model_id if language == "te" else settings.elevenlabs_model_id
    key = hashlib.sha256("\0".join((settings.elevenlabs_voice_id, model, text)).encode("utf-8")).hexdigest()
    with _lock:
        if key in _cache:
            _cache.move_to_end(key)
            return _cache[key]
    post = client.post if client else httpx.post
    try:
        r = post(
            f"{API_URL}/{settings.elevenlabs_voice_id}",
            params={"output_format": OUTPUT_FORMAT},
            headers={"xi-api-key": settings.elevenlabs_api_key},
            json={"text": text, "model_id": model},
            timeout=30.0,
        )
    except httpx.HTTPError as e:
        log.error("ElevenLabs connection problem: %s", type(e).__name__)
        raise VoiceUnavailable("network") from e
    if r.status_code != 200:
        log.error("ElevenLabs API error %s", r.status_code)
        raise VoiceUnavailable({401: "auth", 403: "auth", 429: "rate_limited"}.get(r.status_code, "api_error"))
    if not r.headers.get("content-type", "").startswith("audio/") or not r.content:
        raise VoiceUnavailable("empty")
    with _lock:
        _cache[key] = r.content
        while len(_cache) > _CACHE_ITEMS:
            _cache.popitem(last=False)
    return r.content
