"""Who is calling: checks the Supabase access token on each protected request.

The token is checked by asking Supabase Auth (GET /auth/v1/user), so expired, revoked and deleted
accounts are all refused and no signing key is stored here. A good answer is kept for 30 seconds.
A user id in a request body is never used: the id always comes from the checked token.

When SUPABASE_URL is not set, the app runs in device-only mode: there are no accounts, so these
endpoints work without sign-in, limited per network address.
"""
from __future__ import annotations

import hashlib
import logging
import re
import threading
import time
from dataclasses import dataclass

import httpx
from fastapi import HTTPException, Request

log = logging.getLogger("moveguard.auth")
_UUID = re.compile(r"^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$")
CACHE_S = 30.0


@dataclass(frozen=True)
class User:
    id: str


class AuthServiceDown(Exception):
    pass


class SupabaseAuth:
    def __init__(self, url: str, publishable_key: str, secret_key: str = "", client: httpx.Client | None = None) -> None:
        self.url = url.rstrip("/")
        self._publishable = publishable_key
        self._secret = secret_key
        self._client = client or httpx.Client(timeout=8.0)
        self._cache: dict[str, tuple[float, User]] = {}
        self._lock = threading.Lock()

    @property
    def can_delete(self) -> bool:
        return bool(self._secret)

    def verify(self, token: str) -> User | None:
        key = hashlib.sha256(token.encode("utf-8")).hexdigest()
        now = time.monotonic()
        with self._lock:
            hit = self._cache.get(key)
            if hit and now - hit[0] < CACHE_S:
                return hit[1]
        try:
            r = self._client.get(f"{self.url}/auth/v1/user", headers={"apikey": self._publishable, "Authorization": f"Bearer {token}"})
        except httpx.HTTPError as e:
            log.error("Supabase Auth connection problem: %s", type(e).__name__)
            raise AuthServiceDown from e
        if r.status_code >= 500 or r.status_code == 429:
            raise AuthServiceDown
        if r.status_code != 200:
            return None
        uid = str(r.json().get("id", ""))
        if not _UUID.match(uid):
            return None
        user = User(uid)
        with self._lock:
            self._cache = {k: v for k, v in self._cache.items() if now - v[0] < CACHE_S}
            self._cache[key] = (now, user)
        return user

    def delete_user(self, user: User) -> bool:
        """Deletes the account. The database removes all of its rows through foreign keys."""
        try:
            r = self._client.delete(
                f"{self.url}/auth/v1/admin/users/{user.id}",
                # Supabase accepts a secret key as the bearer value only when it equals the apikey header.
                headers={"apikey": self._secret, "Authorization": f"Bearer {self._secret}"},
            )
        except httpx.HTTPError as e:
            raise AuthServiceDown from e
        with self._lock:
            self._cache = {k: v for k, v in self._cache.items() if v[1].id != user.id}
        if r.status_code not in (200, 204):
            log.error("Account deletion failed: HTTP %s", r.status_code)
        return r.status_code in (200, 204)


def bearer(request: Request) -> str:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    return token.strip() if scheme.lower() == "bearer" else ""


def current_user(auth: SupabaseAuth | None, request: Request) -> User | None:
    """The signed-in user, or None in device-only mode. Raises 401 or 503 otherwise."""
    if auth is None:
        return None
    token = bearer(request)
    try:
        user = auth.verify(token) if token and len(token) < 8000 else None
    except AuthServiceDown as e:
        raise HTTPException(status_code=503, detail={"code": "auth_unavailable", "message": "Sign-in could not be checked. Try again."}) from e
    if user is None:
        raise HTTPException(status_code=401, detail={"code": "not_signed_in", "message": "Please sign in again."})
    return user
