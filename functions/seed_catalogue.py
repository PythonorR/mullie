"""Seeds the read-only subject/concept catalogue.

Run once per Firebase project:  venv/bin/python seed_catalogue.py
Only subjects with a server-side verifier are 'supported' at launch (§2); the
rest accept uploads but archive them until generation can be validated.
"""

import firebase_admin
from firebase_admin import firestore

SUBJECTS = {
    "math": {"name": {"ko": "수학", "en": "Math"}, "support": "supported", "verifier": "sympy"},
    "statistics": {"name": {"ko": "확률과 통계", "en": "Statistics"}, "support": "supported", "verifier": "sympy"},
    "physics": {"name": {"ko": "물리", "en": "Physics"}, "support": "coming_soon", "verifier": "none"},
    "english": {"name": {"ko": "영어", "en": "English"}, "support": "coming_soon", "verifier": "none"},
}

# (id, ko, en, parent, prerequisites, related)
CONCEPTS = [
    ("statistics.basic_probability", "기본 확률", "Basic Probability", None, [], []),
    ("statistics.conditional_probability", "조건부 확률", "Conditional Probability", None, ["statistics.basic_probability"], []),
    ("statistics.random_variables", "확률변수", "Random Variables", None, ["statistics.basic_probability"], []),
    ("statistics.binomial", "이항 분포", "Binomial Distribution", "statistics.random_variables", ["statistics.random_variables"], ["statistics.poisson"]),
    ("statistics.poisson", "포아송 분포", "Poisson Distribution", "statistics.random_variables", ["statistics.random_variables"], ["statistics.binomial"]),
    ("statistics.normal", "정규 분포", "Normal Distribution", "statistics.random_variables", ["statistics.random_variables"], []),
    ("statistics.joint", "결합 분포", "Joint Distribution", "statistics.random_variables", ["statistics.random_variables", "statistics.conditional_probability"], []),
    ("math.sequences", "수열", "Sequences", None, [], []),
    ("math.limits", "극한", "Limits", None, [], []),
    ("math.derivatives", "미분", "Derivatives", None, ["math.limits"], []),
    ("math.integrals", "적분", "Integrals", None, ["math.derivatives"], []),
    ("math.exp_log", "지수와 로그", "Exponents & Logarithms", None, [], []),
    ("math.trigonometry", "삼각함수", "Trigonometry", None, [], []),
]

if __name__ == "__main__":
    firebase_admin.initialize_app()
    db = firestore.client()
    batch = db.batch()
    for sid, s in SUBJECTS.items():
        batch.set(db.document(f"subjects/{sid}"), {"id": sid, **s})
    for cid, ko, en, parent, pre, rel in CONCEPTS:
        batch.set(db.document(f"concepts/{cid}"), {
            "id": cid, "subjectId": cid.split(".")[0], "name": {"ko": ko, "en": en},
            "parentId": parent, "prerequisiteIds": pre, "relatedIds": rel,
        })
    batch.commit()
    print(f"seeded {len(SUBJECTS)} subjects, {len(CONCEPTS)} concepts")
