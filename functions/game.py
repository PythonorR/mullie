"""Server-authoritative learning + game rules.

Python twin of src/domain/{gamification,mastery,scheduler}.ts. The app uses the
TS version for instant feedback and demo mode; these numbers are the ones saved.
tests/test_game.py pins both to the same vectors — change them together.
"""

from __future__ import annotations

import math
from datetime import date, datetime, timedelta

# ─── XP / levels / streak ──────────────────────────────────────────────

XP = dict(correct=10, wrong_but_tried=2, combo_step=2, combo_cap=10, first_try_unseen=5,
          mistake_overcome=30, session_complete=20)


def xp_for_answer(correct: bool, combo: int, first_exposure: bool) -> int:
    if not correct:
        return XP["wrong_but_tried"]
    bonus = min(XP["combo_cap"], max(0, combo - 2) * XP["combo_step"])
    return XP["correct"] + bonus + (XP["first_try_unseen"] if first_exposure else 0)


def xp_to_next(level: int) -> int:
    # Math.round in JS rounds .5 up; Python's round() is banker's rounding.
    return math.floor(60 + 40 * level**1.35 + 0.5)


def level_from_xp(total: int) -> int:
    level, remaining = 1, total
    while remaining >= xp_to_next(level):
        remaining -= xp_to_next(level)
        level += 1
    return level


def update_streak(s: dict, today: str) -> dict:
    if s.get("lastActiveDay") == today:
        return s
    gap = (date.fromisoformat(today) - date.fromisoformat(s["lastActiveDay"])).days if s.get("lastActiveDay") else None
    freezes = s.get("freezes", 0)
    if gap == 1:
        current = s["current"] + 1
    elif gap == 2 and freezes > 0:
        freezes -= 1
        current = s["current"] + 1
    else:
        current = 1
    if current % 7 == 0:
        freezes = min(2, freezes + 1)
    return {"current": current, "longest": max(s.get("longest", 0), current), "lastActiveDay": today, "freezes": freezes}


# ─── Mastery ───────────────────────────────────────────────────────────


def empty_mastery(user_id: str, concept_id: str) -> dict:
    return dict(userId=user_id, conceptId=concept_id, score=0, attempts=0, correct=0, unseenAttempts=0,
                unseenCorrect=0, mistakeCount=0, avgResponseMs=0, lastReviewedAt=None, state="new")


def apply_attempt(m: dict, correct: bool, first_exposure: bool, response_ms: int, estimated_ms: int, at: datetime) -> dict:
    n = dict(m)
    n["attempts"] = m["attempts"] + 1
    n["correct"] = m["correct"] + int(correct)
    n["unseenAttempts"] = m["unseenAttempts"] + int(first_exposure)
    n["unseenCorrect"] = m["unseenCorrect"] + int(first_exposure and correct)
    n["mistakeCount"] = m["mistakeCount"] + int(not correct)
    n["avgResponseMs"] = math.floor((m["avgResponseMs"] * m["attempts"] + response_ms) / n["attempts"] + 0.5)
    n["lastReviewedAt"] = at.isoformat()
    n["score"] = compute_score(n, estimated_ms)
    n["state"] = classify(n)
    return n


def compute_score(m: dict, estimated_ms: int) -> int:
    if m["attempts"] == 0:
        return 0
    overall = (m["correct"] + 1) / (m["attempts"] + 2)
    unseen = (m["unseenCorrect"] + 1) / (m["unseenAttempts"] + 2)
    speed = min(1.0, max(0.0, estimated_ms / max(m["avgResponseMs"], 1))) if estimated_ms > 0 else 0.5
    score = 100 * (0.6 * unseen + 0.3 * overall + 0.1 * speed)
    if m["unseenCorrect"] < 3:
        score = min(score, 69)
    elif m["unseenCorrect"] < 6:
        score = min(score, 89)
    return math.floor(score + 0.5)


def classify(m: dict) -> str:
    if m["attempts"] == 0:
        return "new"
    if m["score"] >= 90:
        return "mastered"
    if m["score"] >= 70:
        return "solid"
    if m["attempts"] >= 3 and m["score"] < 45:
        return "shaky"
    return "learning"


# ─── Spaced repetition ─────────────────────────────────────────────────

LADDER_DAYS = [0, 1, 3, 7, 14, 30]


def initial_schedule(user_id: str, concept_id: str, now: datetime) -> dict:
    return dict(userId=user_id, conceptId=concept_id, stage=0, ease=1.3, dueAt=now.isoformat(), lapses=0)


def next_schedule(s: dict, correct: bool, slow: bool, now: datetime) -> dict:
    stage, ease, lapses = s["stage"], s["ease"], s["lapses"]
    if correct:
        stage = min(stage + 1, len(LADDER_DAYS) - 1)
        if not slow:
            ease = min(2.5, ease + 0.1)
    else:
        stage = min(1, stage)
        ease = max(1.0, ease - 0.2)
        lapses += 1
    base = LADDER_DAYS[stage]
    days = math.floor(base * ease + 0.5) if stage >= 3 else base
    return {**s, "stage": stage, "ease": round(ease, 2), "lapses": lapses, "dueAt": (now + timedelta(days=days)).isoformat()}


# ─── Grading (mirror of src/domain/grading.ts) ─────────────────────────


def grade(q: dict, a: dict) -> bool:
    k = q["kind"]
    t = a.get("kind")
    if k == "multiple_choice":
        return t == "choice" and a.get("index") == q["answerIndex"]
    if k == "true_false":
        return t == "bool" and a.get("value") is q["answer"]
    if k == "fill_blank":
        norm = lambda s: "".join(str(s).split()).lower()  # noqa: E731
        return t == "token" and norm(a.get("value", "")) == norm(q["answer"])
    if k == "arrange_order":
        return t == "order" and a.get("items") == q["items"]
    if k == "find_mistake":
        return t == "line" and a.get("index") == q["wrongLineIndex"]
    if k == "matching":
        truth = {p["left"]: p["right"] for p in q["pairs"]}
        pairs = a.get("pairs") or []
        return t == "pairs" and len(pairs) == len(truth) and all(truth.get(l) == r for l, r in pairs)
    if k == "retry_original":
        if q.get("choices") and q.get("answerIndex") is not None:
            return t == "choice" and a.get("index") == q["answerIndex"]
        return t == "self_grade" and a.get("correct") is True
    return False
