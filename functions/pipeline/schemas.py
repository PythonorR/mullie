"""Schemas for everything the LLM returns, and the strict shapes questions must have.

Two layers on purpose:
- `Gen*` / `Analysis` / `Review` are the *LLM-facing* schemas used with structured
  outputs. They stay loose (optional fields, no numeric bounds) so the schema is
  accepted by the API for every question kind in one call.
- `to_client_question()` converts one generated item into the exact app shape
  (src/domain/types.ts) and raises `StructuralError` if anything is missing or
  inconsistent. That is validation step 2 (구조 검증).
"""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict

QuestionKind = Literal[
    "multiple_choice", "true_false", "fill_blank", "arrange_order", "find_mistake", "matching"
]
LadderStep = Literal["identify", "property", "formula", "spot_error", "compute", "apply"]
Cause = Literal["conceptual", "calculation", "formula", "reading", "logic", "memory", "careless"]


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ─── Step 1: analysis of a captured mistake ─────────────────────────────


class Field(_Strict):
    value: str
    confidence: float  # 0..1, how sure the reader is about this text


class Analysis(_Strict):
    readable: bool
    subject_id: str  # one of the catalogue ids, or "unknown"
    concept_ids: list[str]  # catalogue concept ids, most specific first
    prerequisite_concept_ids: list[str]
    problem_type: str
    difficulty: int  # 1..5
    problem_text: Field
    correct_answer: Field
    official_solution: Optional[Field]
    user_answer: Optional[Field]
    user_work: Optional[Field]
    cause: Optional[Cause]
    # 'confirmed' is never allowed from the model alone — only 'estimated' or 'unknown'.
    cause_certainty: Literal["estimated", "unknown"]
    cause_rationale: Optional[str]


# ─── Step 3: generation ─────────────────────────────────────────────────


class Pair(_Strict):
    left: str
    right: str


class GenQuestion(_Strict):
    kind: QuestionKind
    step: LadderStep
    concept_id: str
    prompt: str
    explanation: str
    difficulty: int
    estimated_seconds: int
    # kind-specific payloads (unused ones are null)
    choices: Optional[list[str]]
    answer_index: Optional[int]
    statement: Optional[str]
    answer_bool: Optional[bool]
    template: Optional[str]
    options: Optional[list[str]]
    answer_token: Optional[str]
    items: Optional[list[str]]
    lines: Optional[list[str]]
    wrong_line_index: Optional[int]
    pairs: Optional[list[Pair]]
    # verification hooks for the recompute step (SymPy syntax, no variables)
    answer_sympy: Optional[str]
    choice_sympy: Optional[list[Optional[str]]]


class Generation(_Strict):
    questions: list[GenQuestion]


# ─── Step 4–5: independent review (blind solve + source consistency) ────


class Review(_Strict):
    # Blind solve — the reviewer never sees the intended answer.
    chosen_index: Optional[int]  # multiple_choice / find_mistake
    chosen_bool: Optional[bool]  # true_false
    chosen_token: Optional[str]  # fill_blank
    chosen_order: Optional[list[str]]  # arrange_order
    chosen_pairs: Optional[list[Pair]]  # matching
    # For multiple_choice: how many choices the reviewer judges defensibly correct.
    defensible_answers: int
    ambiguous: bool
    solver_confidence: float  # 0..1
    # Source consistency
    tests_same_concept: bool
    adds_unstated_conditions: bool
    notes: str


# ─── Structural validation → app shape ──────────────────────────────────


class StructuralError(ValueError):
    pass


def _req(cond: bool, msg: str) -> None:
    if not cond:
        raise StructuralError(msg)


def _nonempty(xs: Optional[list[str]], lo: int, hi: int, name: str) -> list[str]:
    _req(xs is not None, f"{name} missing")
    assert xs is not None
    clean = [x.strip() for x in xs]
    _req(lo <= len(clean) <= hi, f"{name} must have {lo}-{hi} items")
    _req(all(clean), f"{name} has empty item")
    _req(len(set(clean)) == len(clean), f"{name} has duplicates")
    return clean


def to_client_question(g: GenQuestion) -> dict:
    """Returns the kind-specific fields in the app's camelCase shape, or raises StructuralError."""
    _req(bool(g.prompt.strip()), "empty prompt")
    _req(bool(g.explanation.strip()), "empty explanation")
    _req(len(g.prompt) <= 220, "prompt too long for mobile")
    _req(len(g.explanation) <= 240, "explanation too long")
    _req(1 <= g.difficulty <= 5, "difficulty out of range")
    _req(3 <= g.estimated_seconds <= 60, "estimated_seconds out of range")

    k = g.kind
    if k == "multiple_choice":
        choices = _nonempty(g.choices, 3, 5, "choices")
        _req(g.answer_index is not None and 0 <= g.answer_index < len(choices), "bad answer_index")
        return {"choices": choices, "answerIndex": g.answer_index}
    if k == "true_false":
        _req(bool(g.statement and g.statement.strip()), "statement missing")
        _req(g.answer_bool is not None, "answer_bool missing")
        return {"statement": g.statement, "answer": g.answer_bool}
    if k == "fill_blank":
        _req(g.template is not None and g.template.count("___") == 1, "template needs exactly one ___")
        options = _nonempty(g.options, 2, 6, "options")
        _req(g.answer_token is not None and g.answer_token.strip() in options, "answer_token not among options")
        return {"template": g.template, "options": options, "answer": g.answer_token.strip()}  # type: ignore[union-attr]
    if k == "arrange_order":
        return {"items": _nonempty(g.items, 3, 6, "items")}
    if k == "find_mistake":
        lines = _nonempty(g.lines, 2, 6, "lines")
        _req(g.wrong_line_index is not None and 0 <= g.wrong_line_index < len(lines), "bad wrong_line_index")
        return {"lines": lines, "wrongLineIndex": g.wrong_line_index}
    if k == "matching":
        _req(g.pairs is not None and 2 <= len(g.pairs) <= 5, "matching needs 2-5 pairs")
        assert g.pairs is not None
        lefts = [p.left.strip() for p in g.pairs]
        rights = [p.right.strip() for p in g.pairs]
        _req(all(lefts) and all(rights), "empty pair side")
        _req(len(set(lefts)) == len(lefts) and len(set(rights)) == len(rights), "pair sides must be unique")
        return {"pairs": [{"left": l, "right": r} for l, r in zip(lefts, rights)]}
    raise StructuralError(f"unknown kind {k}")
