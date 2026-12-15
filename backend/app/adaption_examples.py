"""Retrieval of relevant examples from the Adaption-generated dataset.

This is dataset RETRIEVAL, not fine-tuning: no model was trained. A few matching question/answer
pairs are added to the Gemini prompt as optional reference text.

The dataset (data/adaption/moveguard_squat_coaching.csv, 1,000 generated rows) was not reviewed by a
person, and some rows contradict this app or give medical opinions. So only rows that pass a strict
filter can ever be retrieved. If the file is missing or broken, retrieval returns nothing and the
assistant works without it.
"""
from __future__ import annotations

import csv
import logging
import math
import re
from collections import Counter
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

log = logging.getLogger("moveguard.adaption")

DATASET_PATH = Path(__file__).resolve().parents[2] / "data" / "adaption" / "moveguard_squat_coaching.csv"
MAX_EXAMPLES = 2
MAX_ANSWER_CHARS = 700
MIN_SCORE = 0.3

# Symptoms, injuries and anything medical: those questions belong to the fixed safety message only.
_MEDICAL = re.compile(
    r"pain|hurt|pinch|\bach(e|es|ing|y)\b|\bsore|dizz|faint|breathless|injur|diagnos|doctor|physio|therap|medic|health|clinic|symptom|"
    r"swell|swollen|numb|tingl|discomfort|strain|sprain|\btear|\bheart|blood|pregnan|arthrit|surg|rehab|condition|disease|herni|vertebra",
    re.IGNORECASE,
)
# Claims about the app, its measurements, camera setup or studies: the app is the only source for those.
_APP_OR_CLAIM = re.compile(
    r"moveguard|\bapps?\b|\bAI\b|camera|video|record|film|upload|footage|phone|software|algorithm|sensor|wearable|landmark|skelet|"
    r"detect|benchmark|dataset|\bstudy\b|studies|research|scientif|\bpaper|privacy|access to|mentioned|described|"
    r"\bi (can't|cannot|can’t) (see|verify|confirm)|\d+(\.\d+)?\s?(%|percent|degrees|°)|calorie|protein|nutrition|supplement|\bdiet",
    re.IGNORECASE,
)

_EXERCISES = {
    "push-up": re.compile(r"\b(push|press)[- ]?ups?\b", re.I),
    "lunge": re.compile(r"\blung(e|es|ing)\b", re.I),
    "plank": re.compile(r"\bplank(s|ing)?\b", re.I),
    "yoga": re.compile(r"\byoga\b", re.I),
    "running": re.compile(r"\b(run|runs|jog|jogging|running)\b(?! shoes)", re.I),
    "deadlift": re.compile(r"\bdead[- ]?lift(s|ing)?\b", re.I),
    "squat": re.compile(r"\bsquat(s|ting)?\b", re.I),
}
_STOP = set(
    "a an and are as at be because but by can could do does doing for from get give had has have help how i if in into is it its just like me my need of on "
    "or our out should so some tell than that the their them then there these they this to too up use want was we what when which while who why will with "
    "would you your im ive am really feel exactly keep make much many good proper correct during exercise squat squats squatting".split()
)


@dataclass(frozen=True)
class Example:
    row: int  # 0-based data row in the CSV
    prompt: str
    answer: str
    tokens: frozenset[str]
    exercises: frozenset[str]


def _stem(w: str) -> str:
    for suffix in ("ing", "es", "s", "e"):
        if w.endswith(suffix) and len(w) - len(suffix) >= 3:
            return w[: -len(suffix)]
    return w


def tokenize(text: str) -> frozenset[str]:
    words = re.findall(r"[a-z]+", text.lower().replace("'", "").replace("’", ""))
    return frozenset(_stem(w) for w in words if len(w) > 2 and w not in _STOP)


def exercises_in(text: str) -> frozenset[str]:
    return frozenset(name for name, rx in _EXERCISES.items() if rx.search(text))


def filter_rows(rows: list[dict]) -> list[Example]:
    """Keep only plain technique rows. Every copy of a repeated prompt is dropped (the answers differ)."""
    key = lambda r: " ".join((r.get("enhanced_prompt") or "").lower().split())  # noqa: E731
    counts = Counter(key(r) for r in rows)
    kept = []
    for i, r in enumerate(rows):
        q, a = (r.get("enhanced_prompt") or "").strip(), (r.get("enhanced_completion") or "").strip()
        if not q or not a or counts[key(r)] > 1:
            continue
        both = f"{q}\n{a}"
        if _MEDICAL.search(both) or _APP_OR_CLAIM.search(both):
            continue
        kept.append(Example(i, q, a, tokenize(q), exercises_in(q)))
    return kept


@lru_cache(maxsize=4)
def load_examples(path: Path = DATASET_PATH) -> tuple[Example, ...]:
    try:
        with open(path, encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
        kept = tuple(filter_rows(rows))
    except (OSError, UnicodeDecodeError, csv.Error) as e:
        log.warning("Adaption dataset not available (%s); continuing without it", type(e).__name__)
        return ()
    log.info("Adaption dataset: %d of %d rows passed the safety filter", len(kept), len(rows))
    return kept


def retrieve(question: str, examples: tuple[Example, ...] | None = None, k: int = MAX_EXAMPLES) -> list[Example]:
    """Best keyword matches, weighted by how rare each word is. Returns [] when nothing is clearly relevant."""
    examples = load_examples() if examples is None else examples
    q = tokenize(question)
    if not q or not examples:
        return []
    asked = exercises_in(question)
    df = Counter(t for e in examples for t in e.tokens)
    idf = {t: math.log(1 + len(examples) / (1 + df[t])) for t in q}
    total = sum(idf.values())
    scored = []
    for e in examples:
        # A push-up question must not pull in squat advice, and the other way round.
        if asked and not asked & e.exercises:
            continue
        score = sum(idf[t] for t in q & e.tokens) / total
        if score >= MIN_SCORE:
            scored.append((score, -e.row, e))
    scored.sort(reverse=True, key=lambda s: s[:2])
    return [e for _, _, e in scored[:k]]


def format_examples(examples: list[Example]) -> str:
    return "\n\n".join(f"Example {n}\nQ: {e.prompt}\nA: {e.answer[:MAX_ANSWER_CHARS]}" for n, e in enumerate(examples, 1))
