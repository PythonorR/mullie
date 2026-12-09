"""Validation pipeline orchestration (master prompt §4 검증 방법, steps 2–6).

    schema → recompute → blind solve → single answer → source consistency → confidence

A question reaches users only if every applicable check passes and the final
confidence is at least CONFIDENCE_THRESHOLD. Every decision — accepted or not —
is returned as a log entry so the error rate can be measured (§16) and prompts
improved. Fewer questions is always better than a wrong one.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable, Optional

from .recompute import recompute
from .schemas import GenQuestion, Review, StructuralError, to_client_question

PIPELINE_VERSION = "2026.12-p1"
CONFIDENCE_THRESHOLD = 0.75

Reviewer = Callable[[GenQuestion], Review]


@dataclass
class Verdict:
    question: GenQuestion
    passed: bool
    confidence: float
    checks: dict[str, str] = field(default_factory=dict)
    reject_reason: Optional[str] = None
    client_fields: Optional[dict] = None

    def record(self) -> dict:
        return {
            "passed": self.passed,
            "confidence": round(self.confidence, 3),
            "checks": self.checks,
            "rejectReason": self.reject_reason,
            "pipelineVersion": PIPELINE_VERSION,
        }


def _fail(v: Verdict, check: str, reason: str) -> Verdict:
    v.checks[check] = "fail"
    v.passed = False
    v.confidence = 0.0
    v.reject_reason = f"{check}: {reason}"
    return v


def _blind_answer_matches(q: GenQuestion, r: Review) -> bool:
    k = q.kind
    if k == "multiple_choice":
        return r.chosen_index == q.answer_index
    if k == "find_mistake":
        return r.chosen_index == q.wrong_line_index
    if k == "true_false":
        return r.chosen_bool is not None and r.chosen_bool == q.answer_bool
    if k == "fill_blank":
        norm = lambda s: "".join((s or "").split()).lower()  # noqa: E731
        return norm(r.chosen_token) == norm(q.answer_token)
    if k == "arrange_order":
        return r.chosen_order is not None and [x.strip() for x in r.chosen_order] == [x.strip() for x in (q.items or [])]
    if k == "matching":
        if not r.chosen_pairs or not q.pairs:
            return False
        truth = {p.left.strip(): p.right.strip() for p in q.pairs}
        return len(r.chosen_pairs) == len(truth) and all(truth.get(p.left.strip()) == p.right.strip() for p in r.chosen_pairs)
    return False


def validate_one(q: GenQuestion, allowed_concepts: set[str], reviewer: Reviewer) -> Verdict:
    v = Verdict(question=q, passed=True, confidence=1.0)

    # 2. 구조 검증
    try:
        v.client_fields = to_client_question(q)
        v.checks["schema"] = "pass"
    except StructuralError as e:
        return _fail(v, "schema", str(e))

    if q.concept_id not in allowed_concepts:
        return _fail(v, "source_consistency", f"concept {q.concept_id} not linked to the mistake")

    # 3. 정답 재계산 (cheap, deterministic — runs before any extra LLM call)
    rc = recompute(q)
    v.checks["recompute"] = rc.outcome
    if rc.outcome == "fail":
        return _fail(v, "recompute", rc.reason or "mismatch")
    if rc.outcome == "skipped":
        v.confidence -= 0.05  # no independent arithmetic evidence

    # 4. 독립 풀이 대조
    try:
        r = reviewer(q)
    except Exception as e:  # noqa: BLE001 — a review we can't get is a review that didn't pass
        return _fail(v, "independent_solve", f"reviewer error: {e}")

    if not _blind_answer_matches(q, r):
        return _fail(v, "independent_solve", f"blind solve disagreed ({r.notes[:120]})")
    v.checks["independent_solve"] = "pass"

    if r.ambiguous or (q.kind == "multiple_choice" and r.defensible_answers != 1):
        return _fail(v, "single_answer", f"ambiguous (defensible={r.defensible_answers})")
    v.checks["single_answer"] = "pass"

    # 5. 원본 일관성 확인
    if not r.tests_same_concept or r.adds_unstated_conditions:
        return _fail(v, "source_consistency", "drifts from the original mistake")
    v.checks["source_consistency"] = "pass"

    # 6. 신뢰도 기준
    v.confidence = max(0.0, min(1.0, v.confidence * (0.6 + 0.4 * r.solver_confidence)))
    if v.confidence < CONFIDENCE_THRESHOLD:
        v.passed = False
        v.reject_reason = f"confidence {v.confidence:.2f} < {CONFIDENCE_THRESHOLD}"
    return v


def dedupe(qs: list[GenQuestion]) -> list[GenQuestion]:
    """Drops near-identical prompts (동일한 문제의 과도한 반복 방지)."""
    seen: set[str] = set()
    out = []
    for q in qs:
        key = "".join(q.prompt.split()).lower() + "|" + (q.statement or "") + "|" + "|".join(q.choices or [])
        if key not in seen:
            seen.add(key)
            out.append(q)
    return out


def validate_batch(qs: list[GenQuestion], allowed_concepts: set[str], reviewer: Reviewer) -> list[Verdict]:
    return [validate_one(q, allowed_concepts, reviewer) for q in dedupe(qs)]
