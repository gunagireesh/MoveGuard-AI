"""Phone number validation (kept in step with frontend/src/features/profile/phone.ts)."""
from __future__ import annotations

import re

_COUNTRY = re.compile(r"^\+[1-9]\d{0,3}$")


def normalize(country_code: str, number: str) -> str | None:
    """Return an E.164 number (+<country><number>) or None if the format is invalid."""
    cc = (country_code or "").strip().replace(" ", "")
    if not cc.startswith("+"):
        cc = "+" + cc
    if not _COUNTRY.match(cc):
        return None
    digits = re.sub(r"[\s\-().]", "", number or "")
    if not digits.isdigit():
        return None
    if cc == "+91":
        digits = digits[1:] if len(digits) == 11 and digits.startswith("0") else digits
        if not re.fullmatch(r"[6-9]\d{9}", digits):
            return None
    elif not 6 <= len(digits) <= 12:
        return None
    full = cc + digits
    return full if 8 <= len(full) - 1 <= 15 else None


def is_e164(value: str) -> bool:
    return bool(re.fullmatch(r"\+[1-9]\d{7,14}", value or ""))


def mask(value: str) -> str:
    """For logs: keep the country code and the last 2 digits only."""
    if not value or len(value) < 6:
        return "***"
    return value[:3] + "*" * (len(value) - 5) + value[-2:]
