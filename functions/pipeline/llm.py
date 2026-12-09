"""All model calls live here, server-side only (the API key never reaches the app).

Three separate calls, each with its own narrow job:
  analyze_mistake  — read the photo/text, extract fields + concepts + likely cause
  generate         — build a micro-learning ladder from the *user-confirmed* mistake
  review           — a fresh call that never sees the intended answer: solve blind,
                     count defensible answers, and judge source consistency

Structured outputs (`output_format=<pydantic model>`) guarantee parseable JSON;
correctness is still checked by validate.py.
"""

from __future__ import annotations

import base64
import json
from typing import Optional

import anthropic

from .schemas import Analysis, GenQuestion, Generation, Review

MODEL = "claude-opus-5-5"
_BETAS = ["server-side-fallback-2026-07-01"]

_client: Optional[anthropic.Anthropic] = None


def client() -> anthropic.Anthropic:
    global _client
    if _client is None:
        # Reads ANTHROPIC_API_KEY from the function's environment (a Secret Manager secret).
        _client = anthropic.Anthropic()
    return _client


class ModelDeclined(RuntimeError):
    pass


def _parse(system: str, content: list[dict], schema, effort: str):
    resp = client().beta.messages.parse(
        model=MODEL,
        max_tokens=16000,
        betas=_BETAS,
        fallbacks="default",  # server-side fallback if the request is declined
        thinking={"type": "adaptive"},
        output_config={"effort": effort},
        system=system,
        messages=[{"role": "user", "content": content}],
        output_format=schema,
    )
    if resp.stop_reason == "refusal":
        raise ModelDeclined(getattr(resp.stop_details, "category", None) or "refusal")
    if resp.stop_reason == "max_tokens" or resp.parsed_output is None:
        raise RuntimeError(f"incomplete output (stop_reason={resp.stop_reason}, request_id={resp._request_id})")
    return resp.parsed_output


# ─── 1. Analysis ────────────────────────────────────────────────────────

ANALYZE_SYSTEM = """You read photos or text of a problem a student got wrong and extract it faithfully.

Rules:
- Transcribe; never solve or "fix" what is written. If the official answer is not visible, leave correct_answer.value empty with confidence 0.
- Confidence is per field: how sure you are the transcription matches the page. Handwriting is usually below 0.8.
- user_answer / user_work only if the student's own writing is visible; otherwise null.
- cause: pick the most likely category only when user_work is visible, and set cause_certainty to "estimated". With no visible work, set cause to null and cause_certainty to "unknown". Never claim certainty.
- concept_ids must come from the catalogue below; choose the most specific. If the subject is not in the catalogue, use subject_id "unknown".
- Math: write expressions in plain text with ^ for powers (e.g. 3^2 e^(-3) / 2!).
"""


def analyze_mistake(images: list[tuple[bytes, str]], typed_text: Optional[str], catalogue: dict) -> Analysis:
    content: list[dict] = []
    for data, media_type in images:
        content.append({"type": "image", "source": {"type": "base64", "media_type": media_type,
                                                     "data": base64.standard_b64encode(data).decode()}})
    content.append({"type": "text", "text": "Catalogue:\n" + json.dumps(catalogue, ensure_ascii=False)})
    if typed_text:
        content.append({"type": "text", "text": f"Student typed:\n{typed_text}"})
    return _parse(ANALYZE_SYSTEM, content, Analysis, effort="medium")


# ─── 2. Generation ──────────────────────────────────────────────────────

GENERATE_SYSTEM = """You design 5–30 second practice questions for a mobile learning game, in Korean.
Every question must come from the student's own mistake below — no generic content.

Build a micro-learning ladder over the mistake's concept, one or two questions per step:
  identify → property → formula → spot_error → compute → apply
Mix kinds (multiple_choice, true_false, fill_blank, arrange_order, find_mistake, matching).
For find_mistake, base the wrong line on the student's actual error when their work is known.

Hard constraints:
- One question per screen; prompt ≤ 120 characters; no long passages; no calculator needed.
- Exactly one correct answer. No trick wording. No conditions the original problem does not imply.
- explanation: one or two short, friendly sentences. Never scold.
- Fill only the fields for the question's kind; set every other kind-specific field to null.
- Numeric answers: set answer_sympy to an exact SymPy expression with no variables
  (use exp(), factorial(), Rational(a,b), E, pi; ** for powers), e.g. "9*exp(-3)/2".
  For numeric multiple_choice also set choice_sympy, one expression per choice (null for non-numeric).
  For non-numeric questions set answer_sympy and choice_sympy to null.
- concept_id must be one of the allowed concept ids.
"""


def generate(mistake: dict, allowed_concepts: list[str], n: int = 8, feedback: Optional[list[str]] = None) -> list[GenQuestion]:
    brief = {
        "problem": mistake["problemText"],
        "correct_answer": mistake["correctAnswer"],
        "student_answer": mistake.get("userAnswer"),
        "student_work": mistake.get("userWork"),
        "likely_cause": mistake.get("cause"),
        "learner": mistake.get("learnerType"),
        "allowed_concept_ids": allowed_concepts,
        "count": n,
    }
    text = json.dumps(brief, ensure_ascii=False)
    if feedback:
        text += "\n\nA previous batch was rejected by validation for these reasons; avoid them:\n- " + "\n- ".join(feedback[:10])
    return _parse(GENERATE_SYSTEM, [{"type": "text", "text": text}], Generation, effort="high").questions


# ─── 3. Independent review ──────────────────────────────────────────────

REVIEW_SYSTEM = """You are an independent checker for practice questions. You are NOT told the intended answer.

1. Solve the question yourself and report your answer in the field for its kind
   (chosen_index for multiple_choice and find_mistake (0-based), chosen_bool, chosen_token,
   chosen_order, chosen_pairs). Leave the other chosen_* fields null.
2. defensible_answers: for multiple_choice, evaluate every choice separately and count how many
   could reasonably be defended as correct. For other kinds use 1 unless several answers fit.
3. ambiguous: true if the wording allows more than one reading or answer.
4. tests_same_concept: does the question practise the concept behind the original mistake?
5. adds_unstated_conditions: does it rely on facts or conditions the original problem doesn't imply?
Be strict: when unsure, say so in solver_confidence and notes.
"""


def review(q: GenQuestion, original_problem: str, concept_name: str) -> Review:
    blind = q.model_dump(exclude={"answer_index", "answer_bool", "answer_token", "wrong_line_index",
                                  "explanation", "answer_sympy", "choice_sympy"})
    if q.kind == "arrange_order" and q.items:
        blind["items"] = sorted(q.items)  # hide the order
    if q.kind == "matching" and q.pairs:
        blind["pairs"] = None
        blind["left"] = [p.left for p in q.pairs]
        blind["right"] = sorted(p.right for p in q.pairs)
    payload = {"original_problem": original_problem, "concept": concept_name, "question": blind}
    return _parse(REVIEW_SYSTEM, [{"type": "text", "text": json.dumps(payload, ensure_ascii=False)}], Review, effort="high")
