"""Validation step 3 — 정답 재계산.

The LLM's numeric answer is never trusted. For any question that carries a
SymPy expression, the server evaluates it and checks:
  - the intended answer's expression evaluates to a finite number
  - for multiple choice: exactly one choice is numerically equal to the
    answer, and it is the one marked correct (this also covers "복수 정답")

Expressions are LLM-produced text, so they are treated as untrusted input:
a strict token allowlist runs *before* SymPy parses anything.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal, Optional

import sympy
from sympy.parsing.sympy_parser import parse_expr, standard_transformations

from .schemas import GenQuestion

Outcome = Literal["pass", "fail", "skipped"]

_ALLOWED_FUNCS = {
    "exp", "log", "sqrt", "factorial", "binomial", "sin", "cos", "tan",
    "asin", "acos", "atan", "Abs", "Rational", "pi", "E", "erf", "gamma",
}
_TOKEN = re.compile(r"\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_]+)|(\*\*|[-+*/(),]))")
_MAX_LEN = 160
_MAX_LITERAL = 10**7
_MAX_POW = 4
_TOL = 1e-9


class UnsafeExpression(ValueError):
    pass


def _check_tokens(expr: str) -> None:
    if len(expr) > _MAX_LEN:
        raise UnsafeExpression("too long")
    if expr.count("**") > _MAX_POW:
        raise UnsafeExpression("too many powers")
    pos = 0
    while pos < len(expr):
        m = _TOKEN.match(expr, pos)
        if not m or m.end() == pos:
            if expr[pos:].strip() == "":
                break
            raise UnsafeExpression(f"bad token at {pos}: {expr[pos:pos+8]!r}")
        num, name, _op = m.groups()
        if num is not None and float(num) > _MAX_LITERAL:
            raise UnsafeExpression("literal too large")
        if name is not None and name not in _ALLOWED_FUNCS:
            raise UnsafeExpression(f"name not allowed: {name}")
        pos = m.end()


_LOCALS = {name: getattr(sympy, name) for name in _ALLOWED_FUNCS}


def evaluate(expr: str) -> float:
    """Safely evaluate a constant SymPy expression to a float."""
    expr = expr.replace("^", "**")
    _check_tokens(expr)
    parsed = parse_expr(expr, local_dict=dict(_LOCALS), global_dict={"__builtins__": {}, **_sympy_globals()},
                        transformations=standard_transformations, evaluate=True)
    if parsed.free_symbols:
        raise UnsafeExpression("expression has free variables")
    value = complex(sympy.N(parsed, 30))
    if abs(value.imag) > _TOL or value.real != value.real or abs(value.real) == float("inf"):
        raise UnsafeExpression("not a finite real number")
    return value.real


def _sympy_globals() -> dict:
    # parse_expr needs these constructor names for the code it generates.
    return {"Integer": sympy.Integer, "Float": sympy.Float, "Symbol": sympy.Symbol, "Rational": sympy.Rational}


def _close(a: float, b: float) -> bool:
    return abs(a - b) <= max(_TOL, 1e-6 * max(abs(a), abs(b)))


@dataclass
class RecomputeResult:
    outcome: Outcome
    reason: Optional[str] = None


def recompute(q: GenQuestion) -> RecomputeResult:
    if not q.answer_sympy:
        # Non-numeric (concept / property) question — nothing to compute.
        return RecomputeResult("skipped")
    try:
        truth = evaluate(q.answer_sympy)
    except Exception as e:  # noqa: BLE001 — any parse/eval failure is a rejection
        return RecomputeResult("fail", f"answer_sympy not evaluable: {e}")

    if q.kind == "multiple_choice":
        if not q.choice_sympy or not q.choices or len(q.choice_sympy) != len(q.choices):
            return RecomputeResult("fail", "numeric multiple choice needs choice_sympy for every choice")
        matches = []
        for i, e in enumerate(q.choice_sympy):
            if e is None:
                continue
            try:
                if _close(evaluate(e), truth):
                    matches.append(i)
            except Exception as err:  # noqa: BLE001
                return RecomputeResult("fail", f"choice {i} not evaluable: {err}")
        if len(matches) != 1:
            return RecomputeResult("fail", f"{len(matches)} choices equal the answer (need exactly 1)")
        if matches[0] != q.answer_index:
            return RecomputeResult("fail", f"answer_index {q.answer_index} but choice {matches[0]} is correct")
        return RecomputeResult("pass")

    if q.kind == "fill_blank" and q.answer_token is not None and q.options:
        # Numeric fill-in: the marked token must be the only option equal to the answer.
        hits = []
        for o in q.options:
            try:
                if _close(evaluate(o), truth):
                    hits.append(o)
            except Exception:  # noqa: BLE001 — non-numeric option, ignore
                continue
        if hits and hits != [q.answer_token.strip()]:
            return RecomputeResult("fail", f"numeric options matching answer: {hits}")
        return RecomputeResult("pass" if hits else "skipped")

    return RecomputeResult("pass")
