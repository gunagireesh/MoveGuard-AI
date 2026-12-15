"""The emergency SMS text. Built on the server from validated fields only (no free text),
so the endpoint cannot be used to send arbitrary messages. Kept in step with
frontend/src/features/emergency/emergencyMessage.ts (used for the pre-filled SMS fallback)."""
from __future__ import annotations

REASONS = {
    "manual_sos": "pressed the SOS button in the app",
    "user_requested_help": "said they need help after a possible distress event during exercise",
    "discomfort_report": "reported discomfort during exercise and asked the app to tell you",
    "no_response": "did not respond to a safety check after a possible distress event during exercise",
}


def build_message(user_name: str, reason: str, event_time: str, lat: float | None = None, lng: float | None = None) -> str:
    who = user_name.strip() or "A MoveGuard AI user"
    lines = [
        "Automated MoveGuard AI alert.",
        f"{who} {REASONS[reason]} at {event_time}.",
        "This is not a confirmed injury. Please try to contact them now.",
    ]
    if lat is not None and lng is not None:
        lines.append(f"Location shared with their permission: https://maps.google.com/?q={lat:.5f},{lng:.5f}")
    lines.append("If you cannot reach them and think it is an emergency, call 112.")
    return " ".join(lines)
