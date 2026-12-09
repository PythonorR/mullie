from datetime import datetime, timezone

import pytest

import game
from pipeline.recompute import UnsafeExpression, evaluate, recompute
from pipeline.schemas import GenQuestion, Pair, Review, StructuralError, to_client_question
from pipeline.validate import CONFIDENCE_THRESHOLD, validate_batch, validate_one

CONCEPTS = {"statistics.poisson"}


def q(**kw) -> GenQuestion:
    base = dict(
        kind="multiple_choice", step="apply", concept_id="statistics.poisson",
        prompt="버스가 10분에 평균 2대. 10분 동안 0대일 확률은?", explanation="k=0이면 e^{-λ}.",
        difficulty=3, estimated_seconds=20,
        choices=["e^{-2}", "2e^{-2}", "1 − e^{-2}", "e^{-1}"], answer_index=0,
        statement=None, answer_bool=None, template=None, options=None, answer_token=None,
        items=None, lines=None, wrong_line_index=None, pairs=None,
        answer_sympy="exp(-2)", choice_sympy=["exp(-2)", "2*exp(-2)", "1-exp(-2)", "exp(-1)"],
    )
    base.update(kw)
    return GenQuestion(**base)


def good_review(chosen=0, **kw) -> Review:
    base = dict(chosen_index=chosen, chosen_bool=None, chosen_token=None, chosen_order=None, chosen_pairs=None,
                defensible_answers=1, ambiguous=False, solver_confidence=0.95,
                tests_same_concept=True, adds_unstated_conditions=False, notes="")
    base.update(kw)
    return Review(**base)


# ─── recompute ─────────────────────────────────────────────────────────


def test_evaluate_poisson():
    assert evaluate("9*exp(-3)/2") == pytest.approx(0.22404, abs=1e-5)
    assert evaluate("3^2*exp(-3)/factorial(2)") == pytest.approx(0.22404, abs=1e-5)


@pytest.mark.parametrize("bad", ["__import__('os')", "x+1", "open('f')", "1e99999", "a" * 200, "lambda: 1", "exp(-2).real"])
def test_evaluate_rejects_unsafe(bad):
    with pytest.raises(Exception):
        evaluate(bad)


def test_unsafe_is_specific():
    with pytest.raises(UnsafeExpression):
        evaluate("os.system")


def test_recompute_catches_wrong_index():
    r = recompute(q(answer_index=1))
    assert r.outcome == "fail" and "choice 0 is correct" in (r.reason or "")


def test_recompute_catches_two_equal_choices():
    r = recompute(q(choice_sympy=["exp(-2)", "exp(-2)*1", "1-exp(-2)", "exp(-1)"]))
    assert r.outcome == "fail" and "2 choices" in (r.reason or "")


def test_recompute_skips_conceptual():
    assert recompute(q(answer_sympy=None, choice_sympy=None)).outcome == "skipped"


# ─── structure ─────────────────────────────────────────────────────────


def test_structure_fill_blank_needs_one_blank():
    g = q(kind="fill_blank", choices=None, answer_index=None, template="___ / ___", options=["k!", "λ!"], answer_token="k!",
          answer_sympy=None, choice_sympy=None)
    with pytest.raises(StructuralError):
        to_client_question(g)


def test_structure_matching_unique_sides():
    g = q(kind="matching", choices=None, answer_index=None, answer_sympy=None, choice_sympy=None,
          pairs=[Pair(left="포아송", right="λ"), Pair(left="이항", right="λ")])
    with pytest.raises(StructuralError):
        to_client_question(g)


def test_structure_client_shape():
    assert to_client_question(q()) == {"choices": ["e^{-2}", "2e^{-2}", "1 − e^{-2}", "e^{-1}"], "answerIndex": 0}


# ─── full pipeline with a fake reviewer ────────────────────────────────


def test_pass_through_all_checks():
    v = validate_one(q(), CONCEPTS, lambda _: good_review())
    assert v.passed, v.reject_reason
    assert v.confidence >= CONFIDENCE_THRESHOLD
    assert v.checks == {"schema": "pass", "recompute": "pass", "independent_solve": "pass",
                        "single_answer": "pass", "source_consistency": "pass"}


def test_blind_solver_disagreement_rejects():
    v = validate_one(q(), CONCEPTS, lambda _: good_review(chosen=2))
    assert not v.passed and v.reject_reason.startswith("independent_solve")


def test_multiple_defensible_answers_rejects():
    v = validate_one(q(), CONCEPTS, lambda _: good_review(defensible_answers=2))
    assert not v.passed and v.reject_reason.startswith("single_answer")


def test_drift_from_source_rejects():
    v = validate_one(q(), CONCEPTS, lambda _: good_review(adds_unstated_conditions=True))
    assert not v.passed and v.reject_reason.startswith("source_consistency")


def test_unknown_concept_rejects_before_llm_call():
    called = []
    v = validate_one(q(concept_id="physics.momentum"), CONCEPTS, lambda x: called.append(x) or good_review())
    assert not v.passed and not called


def test_recompute_failure_skips_reviewer():
    called = []
    v = validate_one(q(answer_index=3), CONCEPTS, lambda x: called.append(x) or good_review(chosen=3))
    assert not v.passed and v.reject_reason.startswith("recompute") and not called


def test_low_solver_confidence_rejects():
    v = validate_one(q(answer_sympy=None, choice_sympy=None), CONCEPTS, lambda _: good_review(solver_confidence=0.1))
    assert not v.passed and "confidence" in v.reject_reason


def test_reviewer_crash_rejects():
    def boom(_):
        raise RuntimeError("timeout")
    assert not validate_one(q(), CONCEPTS, boom).passed


def test_dedupe():
    assert len(validate_batch([q(), q()], CONCEPTS, lambda _: good_review())) == 1


# ─── game rules: same vectors as src/domain/__tests__ ──────────────────

NOW = datetime(2026, 12, 9, 9, tzinfo=timezone.utc)


def test_game_xp_and_streak_match_ts():
    assert game.xp_for_answer(False, 0, True) == 2
    assert game.xp_for_answer(True, 1, False) == 10
    assert game.xp_for_answer(True, 100, False) == 20
    s = game.update_streak({"current": 5, "longest": 5, "lastActiveDay": "2026-12-07", "freezes": 1}, "2026-12-09")
    assert s["current"] == 6 and s["freezes"] == 0
    assert game.update_streak({"current": 5, "longest": 5, "lastActiveDay": "2026-12-07", "freezes": 0}, "2026-12-09")["current"] == 1


def test_game_mastery_cap_matches_ts():
    m = game.empty_mastery("u", "c")
    for _ in range(50):
        m = game.apply_attempt(m, True, False, 3000, 10000, NOW)
    assert m["score"] <= 69 and m["state"] != "mastered"


def test_game_level_curve_matches_ts():
    # xpToNext(1) = round(60 + 40 * 1) = 100 ; xpToNext(2) = round(60 + 40 * 2^1.35) = 162
    assert game.xp_to_next(1) == 100 and game.xp_to_next(2) == 162
    assert game.level_from_xp(99) == 1 and game.level_from_xp(100) == 2 and game.level_from_xp(262) == 3


def test_game_schedule_lapse_matches_ts():
    s = game.initial_schedule("u", "c", NOW)
    for _ in range(4):
        s = game.next_schedule(s, True, False, NOW)
    s = game.next_schedule(s, False, False, NOW)
    assert s["stage"] == 1 and s["lapses"] == 1


def test_server_grading():
    assert game.grade({"kind": "matching", "pairs": [{"left": "a", "right": "1"}, {"left": "b", "right": "2"}]},
                      {"kind": "pairs", "pairs": [["b", "2"], ["a", "1"]]})
    assert not game.grade({"kind": "true_false", "answer": True}, {"kind": "bool", "value": 1})
