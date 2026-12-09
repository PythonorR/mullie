"""Mullie Cloud Functions (Python, 2nd gen).

Flow for one mistake (docs/04-user-flows.md):
  client creates users/{uid}/mistakes/{id} (status=uploaded)
    → on_mistake_created: OCR + analysis → status=needs_confirmation | archived | failed
  client calls confirm_mistake with the user-checked fields
    → retry_original question written immediately (playable at once)
    → status=confirmed → on_mistake_updated: generate → validate → write passing questions → status=ready
  client calls submit_session → server re-grades, awards XP, updates mastery + schedules
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

import firebase_admin
from firebase_admin import firestore, messaging, storage
from firebase_functions import firestore_fn, https_fn, options

import game
from pipeline import llm
from pipeline.validate import PIPELINE_VERSION, validate_batch

firebase_admin.initialize_app()
options.set_global_options(region="asia-northeast3", memory=options.MemoryOption.GB_1, timeout_sec=300)

SECRETS = ["ANTHROPIC_API_KEY"]
MIN_GOOD_QUESTIONS = 3
log = logging.getLogger("mullie")


def db():
    return firestore.client()


def now() -> datetime:
    return datetime.now(timezone.utc)


def _uid(req: https_fn.CallableRequest) -> str:
    if req.auth is None:
        raise https_fn.HttpsError(https_fn.FunctionsErrorCode.UNAUTHENTICATED, "sign in first")
    return req.auth.uid


# ─── 1. Analysis ───────────────────────────────────────────────────────


@firestore_fn.on_document_created(document="users/{uid}/mistakes/{mid}", secrets=SECRETS)
def on_mistake_created(event: firestore_fn.Event[Any]) -> None:
    snap = event.data
    if snap is None:
        return
    m = snap.to_dict()
    if m.get("origin") != "user" or m.get("status") != "uploaded":
        return
    ref = snap.reference
    ref.update({"status": "analyzing"})
    uid = event.params["uid"]
    try:
        user = db().document(f"users/{uid}").get().to_dict() or {}
        subjects = {s.id: s.to_dict() for s in db().collection("subjects").stream()}
        concepts = [c.to_dict() | {"id": c.id} for c in db().collection("concepts").stream()
                    if (c.to_dict() or {}).get("subjectId") in set(user.get("subjectIds", []))]
        catalogue = {"subjects": [{"id": k, "name": v["name"]} for k, v in subjects.items()],
                     "concepts": [{"id": c["id"], "subjectId": c["subjectId"], "name": c["name"]} for c in concepts]}

        bucket = storage.bucket()
        images = []
        for path in m.get("storagePaths", []):
            blob = bucket.blob(path)
            blob.reload()
            images.append((blob.download_as_bytes(), blob.content_type or "image/jpeg"))
        typed = (m.get("extracted") or {}).get("problemText", {}).get("value")

        a = llm.analyze_mistake(images, typed, catalogue)
        if not a.readable:
            ref.update({"status": "failed"})
            return

        known = {c["id"] for c in concepts}
        f = lambda x: None if x is None else {"value": x.value, "confidence": x.confidence, "editedByUser": False}  # noqa: E731
        support = subjects.get(a.subject_id, {}).get("support")
        ref.update({
            "status": "needs_confirmation" if support == "supported" else "archived",
            "subjectId": a.subject_id if a.subject_id in subjects else None,
            "conceptIds": [c for c in a.concept_ids if c in known],
            "prerequisiteConceptIds": [c for c in a.prerequisite_concept_ids if c in known],
            "problemType": a.problem_type,
            "difficulty": max(1, min(5, a.difficulty)),
            "extracted": {
                "problemText": f(a.problem_text),
                "correctAnswer": f(a.correct_answer),
                "officialSolution": f(a.official_solution),
                "userAnswer": f(a.user_answer),
                "userWork": f(a.user_work),
            },
            # Without the student's work the cause is never stored as fact (§3).
            "cause": {
                "value": a.cause if a.user_work else None,
                "certainty": a.cause_certainty if a.user_work else "unknown",
                "rationale": a.cause_rationale if a.user_work else None,
            },
        })
    except Exception:
        log.exception("analysis failed for %s", ref.path)
        ref.update({"status": "failed"})


# ─── 2. Confirmation → instant retry card ──────────────────────────────


@https_fn.on_call()
def confirm_mistake(req: https_fn.CallableRequest) -> dict:
    uid = _uid(req)
    d = req.data or {}
    ref = db().document(f"users/{uid}/mistakes/{d['mistakeId']}")
    m = ref.get().to_dict()
    if not m or m.get("status") != "needs_confirmation":
        raise https_fn.HttpsError(https_fn.FunctionsErrorCode.FAILED_PRECONDITION, "not awaiting confirmation")
    problem, answer = str(d.get("problemText", "")).strip(), str(d.get("correctAnswer", "")).strip()
    if not problem or not answer:
        raise https_fn.HttpsError(https_fn.FunctionsErrorCode.INVALID_ARGUMENT, "problem and answer are required")

    ex = m["extracted"]

    def confirmed(key: str, value: Any) -> Any:
        if value in (None, ""):
            return None
        old = ex.get(key) or {}
        return {"value": value, "confidence": 1.0, "editedByUser": old.get("value") != value}

    concept_ids = [c for c in d.get("conceptIds", []) if c in set(m.get("conceptIds", []))] or m.get("conceptIds", [])
    batch = db().batch()
    batch.update(ref, {
        "extracted.problemText": confirmed("problemText", problem),
        "extracted.correctAnswer": confirmed("correctAnswer", answer),
        "extracted.userAnswer": confirmed("userAnswer", d.get("userAnswer")),
        "extracted.userWork": confirmed("userWork", d.get("userWork")),
        "conceptIds": concept_ids,
        "status": "confirmed",
        "confirmedAt": now().isoformat(),
    })
    # §4 생성 대기 시간 처리: the original problem is playable right away. It's the user's own
    # confirmed text, so it skips generation checks (nothing was generated).
    qref = db().collection(f"users/{uid}/questions").document()
    batch.set(qref, {
        "id": qref.id, "mistakeId": ref.id, "conceptIds": concept_ids, "kind": "retry_original",
        "step": "identify", "prompt": problem[:600], "choices": None, "answerIndex": None, "answerText": answer,
        "explanation": "틀렸던 문제를 다시 풀어봤어요. 이제 하나씩 쪼개서 연습해요.",
        "difficulty": m.get("difficulty") or 3, "estimatedSeconds": 60, "status": "active",
        "validation": {"passed": True, "confidence": 1.0, "checks": {"schema": "pass", "source_consistency": "pass"},
                       "rejectReason": None, "pipelineVersion": PIPELINE_VERSION},
        "stats": {"attempts": 0, "correct": 0, "totalMs": 0, "reports": 0},
        "createdAt": now().isoformat(), "origin": "user",
    })
    for cid in concept_ids:
        sref = db().document(f"users/{uid}/schedules/{cid}")
        if not sref.get().exists:
            batch.set(sref, game.initial_schedule(uid, cid, now()))
    batch.commit()
    return {"ok": True}


# ─── 3. Generation + validation ────────────────────────────────────────


@firestore_fn.on_document_updated(document="users/{uid}/mistakes/{mid}", secrets=SECRETS, timeout_sec=540)
def on_mistake_updated(event: firestore_fn.Event[Any]) -> None:
    before, after = event.data.before.to_dict(), event.data.after.to_dict()
    if before.get("status") == "confirmed" or after.get("status") != "confirmed":
        return
    uid, mid = event.params["uid"], event.params["mid"]
    ref = event.data.after.reference
    ex = after["extracted"]
    concept_ids = after.get("conceptIds", [])
    user = db().document(f"users/{uid}").get().to_dict() or {}
    concept_names = {c.id: (c.to_dict() or {}).get("name", {}).get("ko", c.id)
                     for c in db().collection("concepts").stream() if c.id in set(concept_ids)}
    brief = {
        "problemText": ex["problemText"]["value"],
        "correctAnswer": ex["correctAnswer"]["value"],
        "userAnswer": (ex.get("userAnswer") or {}).get("value"),
        "userWork": (ex.get("userWork") or {}).get("value"),
        "cause": after.get("cause", {}).get("value"),
        "learnerType": user.get("learnerType"),
    }
    reviewer = lambda q: llm.review(q, brief["problemText"], concept_names.get(q.concept_id, q.concept_id))  # noqa: E731

    accepted, feedback = [], None
    for attempt in range(2):  # one regeneration round with rejection reasons fed back
        try:
            generated = llm.generate(brief, concept_ids, n=8, feedback=feedback)
        except Exception:
            log.exception("generation failed for %s", ref.path)
            break
        verdicts = validate_batch(generated, set(concept_ids), reviewer)
        _log_verdicts(uid, mid, attempt, verdicts)
        accepted += [v for v in verdicts if v.passed]
        if len(accepted) >= MIN_GOOD_QUESTIONS:
            break
        feedback = [v.reject_reason for v in verdicts if v.reject_reason]

    batch = db().batch()
    for v in accepted:
        q = v.question
        qref = db().collection(f"users/{uid}/questions").document()
        batch.set(qref, {
            "id": qref.id, "mistakeId": mid, "conceptIds": [q.concept_id], "kind": q.kind, "step": q.step,
            "prompt": q.prompt, "explanation": q.explanation, "difficulty": q.difficulty,
            "estimatedSeconds": q.estimated_seconds, **(v.client_fields or {}),
            "validation": v.record(), "status": "active",
            "stats": {"attempts": 0, "correct": 0, "totalMs": 0, "reports": 0},
            "createdAt": now().isoformat(), "origin": "user",
        })
    # With too few good questions the retry card alone carries the session (§4 step 6).
    batch.update(ref, {"status": "ready"})
    batch.commit()
    _notify_ready(uid, user, len(accepted))


def _log_verdicts(uid: str, mid: str, attempt: int, verdicts: list) -> None:
    """Feeds the AI-generated Question Error Rate metric and prompt tuning (§16)."""
    batch = db().batch()
    for v in verdicts:
        batch.set(db().collection("validationLog").document(), {
            "uid": uid, "mistakeId": mid, "attempt": attempt, "kind": v.question.kind, "step": v.question.step,
            "passed": v.passed, "confidence": v.confidence, "checks": v.checks, "rejectReason": v.reject_reason,
            "pipelineVersion": PIPELINE_VERSION, "at": now().isoformat(),
        })
    batch.commit()


def _notify_ready(uid: str, user: dict, n: int) -> None:
    token = user.get("fcmToken")
    if not token:
        return
    try:
        messaging.send(messaging.Message(
            token=token,
            notification=messaging.Notification(title="멀리", body=f"연습 문제 {n}개가 준비됐어요. 한 판 할까?" if n else "다시 풀어볼 준비가 됐어요."),
        ))
    except Exception:
        log.warning("push failed for %s", uid)


# ─── 4. Sessions ───────────────────────────────────────────────────────


@https_fn.on_call()
def submit_session(req: https_fn.CallableRequest) -> dict:
    uid = _uid(req)
    d = req.data or {}
    attempts = d.get("attempts", [])[:60]
    t = now()
    today = d.get("localDay") or t.date().isoformat()
    user_ref = db().document(f"users/{uid}")

    @firestore.transactional
    def run(tx):
        user = user_ref.get(transaction=tx).to_dict()
        qrefs = {a["questionId"]: db().document(f"users/{uid}/questions/{a['questionId']}") for a in attempts}
        questions = {k: (r.get(transaction=tx).to_dict() or None) for k, r in qrefs.items()}
        concept_ids = {c for q in questions.values() if q for c in q["conceptIds"]}
        mastery = {c: (db().document(f"users/{uid}/mastery/{c}").get(transaction=tx).to_dict() or game.empty_mastery(uid, c)) for c in concept_ids}
        sched = {c: (db().document(f"users/{uid}/schedules/{c}").get(transaction=tx).to_dict() or game.initial_schedule(uid, c, t)) for c in concept_ids}
        seen = {k for k in qrefs if db().document(f"users/{uid}/seen/{k}").get(transaction=tx).exists}
        before_state = {c: m["state"] for c, m in mastery.items()}

        xp = combo = best = correct_count = 0
        session_ref = db().collection(f"users/{uid}/sessions").document()
        for a in attempts:
            q = questions.get(a["questionId"])
            if not q:
                continue
            ok = game.grade(q, a["answer"])  # server re-grades — the client's verdict is ignored
            first = a["questionId"] not in seen
            seen.add(a["questionId"])
            combo = combo + 1 if ok else 0
            best, correct_count = max(best, combo), correct_count + int(ok)
            xp += game.xp_for_answer(ok, combo, first)
            ms = max(0, min(int(a.get("responseMs", 0)), 600_000))
            est = q["estimatedSeconds"] * 1000
            for c in q["conceptIds"]:
                mastery[c] = game.apply_attempt(mastery[c], ok, first, ms, est, t)
                sched[c] = game.next_schedule(sched[c], ok, ms > 2 * est, t)
            tx.set(db().collection(f"users/{uid}/attempts").document(), {
                "userId": uid, "questionId": a["questionId"], "mistakeId": q["mistakeId"], "conceptIds": q["conceptIds"],
                "sessionId": session_ref.id, "answer": a["answer"], "correct": ok, "responseMs": ms,
                "firstExposure": first, "answeredAt": t.isoformat(),
            })
            tx.set(db().document(f"users/{uid}/seen/{a['questionId']}"), {"at": t.isoformat()})
            tx.update(qrefs[a["questionId"]], {
                "stats.attempts": firestore.Increment(1), "stats.correct": firestore.Increment(int(ok)),
                "stats.totalMs": firestore.Increment(ms),
            })

        overcome = [c for c, m in mastery.items()
                    if m["mistakeCount"] > 0 and m["state"] in ("solid", "mastered") and before_state[c] not in ("solid", "mastered")]
        xp += game.XP["session_complete"] + len(overcome) * game.XP["mistake_overcome"]

        p = user["progress"]
        prev_level = p["level"]
        total = p["xp"] + xp
        level = game.level_from_xp(total)
        streak = game.update_streak(p["streak"], today)
        tx.update(user_ref, {"progress": {"xp": total, "level": level, "streak": streak}})
        for c in concept_ids:
            tx.set(db().document(f"users/{uid}/mastery/{c}"), mastery[c])
            tx.set(db().document(f"users/{uid}/schedules/{c}"), sched[c])
        tx.set(session_ref, {
            "id": session_ref.id, "userId": uid, "mode": d.get("mode", "daily_mission"),
            "questionIds": [a["questionId"] for a in attempts], "startedAt": d.get("startedAt"), "endedAt": t.isoformat(),
            "xpEarned": xp, "correctCount": correct_count, "bestCombo": best, "overcomeConceptIds": overcome,
        })
        return {"xpEarned": xp, "totalXp": total, "level": level, "leveledUp": level > prev_level, "streak": streak,
                "correctCount": correct_count, "total": len(attempts), "bestCombo": best, "overcomeConceptIds": overcome}

    result = run(db().transaction())
    _monitor_questions(uid, {a["questionId"] for a in attempts})
    return result


def _monitor_questions(uid: str, qids: set[str]) -> None:
    """§4 step 7: auto-suspend questions whose live stats look wrong."""
    for qid in qids:
        ref = db().document(f"users/{uid}/questions/{qid}")
        q = ref.get().to_dict()
        if not q or q.get("status") != "active" or q["kind"] == "retry_original":
            continue
        s = q.get("stats", {})
        n = s.get("attempts", 0)
        if n < 6:
            continue
        acc = s.get("correct", 0) / n
        avg_ms = s.get("totalMs", 0) / n
        if acc < 0.2 or avg_ms > 4 * q["estimatedSeconds"] * 1000:
            ref.update({"status": "suspended"})
            db().collection("reviewQueue").add({"uid": uid, "questionId": qid, "reason": "stats", "accuracy": acc,
                                                "avgMs": avg_ms, "pipelineVersion": q["validation"]["pipelineVersion"],
                                                "at": now().isoformat()})


@https_fn.on_call()
def build_session(req: https_fn.CallableRequest) -> dict:
    """Non-daily modes. Phase 1: revenge = questions on concepts with past misses."""
    uid = _uid(req)
    mode = (req.data or {}).get("mode")
    qs = [q.to_dict() for q in db().collection(f"users/{uid}/questions").where("status", "==", "active").stream()]
    if mode == "revenge":
        weak = {m.id for m in db().collection(f"users/{uid}/mastery").stream() if (m.to_dict() or {}).get("mistakeCount", 0) > 0}
        qs = [q for q in qs if set(q["conceptIds"]) & weak or q["kind"] == "retry_original"]
    else:
        raise https_fn.HttpsError(https_fn.FunctionsErrorCode.UNIMPLEMENTED, f"{mode} arrives in a later phase")
    for q in qs:
        q.pop("stats", None)
    return {"questions": qs[:12]}


# ─── 5. Reports & deletion ─────────────────────────────────────────────


@https_fn.on_call()
def report_question(req: https_fn.CallableRequest) -> dict:
    uid = _uid(req)
    d = req.data or {}
    ref = db().document(f"users/{uid}/questions/{d['questionId']}")
    q = ref.get().to_dict()
    if not q:
        raise https_fn.HttpsError(https_fn.FunctionsErrorCode.NOT_FOUND, "no such question")
    # Reported → stop serving immediately, review later (§4 step 7).
    ref.update({"status": "suspended", "stats.reports": firestore.Increment(1)})
    db().collection("reviewQueue").add({"uid": uid, "questionId": d["questionId"], "reason": str(d.get("reason", ""))[:40],
                                        "kind": q["kind"], "pipelineVersion": q["validation"]["pipelineVersion"],
                                        "at": now().isoformat()})
    return {"ok": True}


def _delete_mistake(uid: str, mid: str) -> None:
    ref = db().document(f"users/{uid}/mistakes/{mid}")
    m = ref.get().to_dict() or {}
    for path in m.get("storagePaths", []):
        storage.bucket().blob(path).delete()
    for q in db().collection(f"users/{uid}/questions").where("mistakeId", "==", mid).stream():
        q.reference.delete()
    ref.delete()


@https_fn.on_call()
def delete_mistake(req: https_fn.CallableRequest) -> dict:
    _delete_mistake(_uid(req), (req.data or {})["mistakeId"])
    return {"ok": True}


@https_fn.on_call()
def delete_my_data(req: https_fn.CallableRequest) -> dict:
    """Removes every upload and record for the caller (§12 개인정보 삭제)."""
    uid = _uid(req)
    for blob in storage.bucket().list_blobs(prefix=f"users/{uid}/"):
        blob.delete()
    db().recursive_delete(db().document(f"users/{uid}"))
    return {"ok": True}
