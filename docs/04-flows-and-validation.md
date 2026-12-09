# 04 · 핵심 흐름과 검증 파이프라인

## 첫 사용

```
앱 실행 → 익명 로그인 → 온보딩 3단계(이름·학습자 유형 / 준비 중인 시험 / 과목)
       → 곧바로 오답 찍기 화면 ("첫 오답을 보여줘!")
```

지원 예정 과목을 고르면 그 자리에서 "오답은 모아둘 수 있고, 지원이 시작되면 알려준다"고 안내한다.

## 오답 하나의 여정

```
[Capture]  찍기 / 사진·스크린샷 / 직접 입력
   │  Storage 업로드 + mistakes 문서 생성 (status=uploaded)
   ▼
[Analyzing]  Mullie "생각 중" + 단계 문구 (문제 읽는 중 → 개념 찾는 중 → 어디서 꼬였는지)
   │  on_mistake_created: analyze_mistake
   ▼
[Confirm]  읽은 내용 확인·수정. 흐린 필드는 코랄 표시. 원인은 "아마도…"로만 표시.
   │  confirm_mistake: 사용자 확인값 저장 + retry_original 문제 즉시 생성
   ▼
[Ready]  "한 번 더 해볼까?" → 바로 원본 재도전
   │  동시에 on_mistake_updated: generate → validate → 통과한 문제만 저장 → status=ready
   ▼
[Learning]  원본 재도전 후, 검증을 통과한 변형 문제가 2초마다 세션 뒤에 붙는다
   │  앱을 떠났다면 준비 완료 시 푸시 알림
   ▼
[Session Complete]  서버가 다시 채점한 XP·Streak·정답률·콤보·극복 개념
```

빈 로딩 화면에서 기다리는 시간은 분석 단계뿐이다. 문제 생성은 사용자가 원본을 다시 푸는 동안 진행된다.

## 학습 화면 규칙

- 한 화면 한 문제, 선택 → "확인". 원본 재도전은 종이에 풀고 "정답 보기" → "맞혔어요 / 한 번 더"로 스스로 채점.
- 정답: 라임 시트 "좋아!", +XP, Mullie 점프, 성공 햅틱.
- 오답: 코랄 틴트 시트 "아깝다, 한 번 더 보자", 짧은 해설, Mullie 끄덕임, 부드러운 햅틱. 틀린 문제는 세션 끝에 한 번 더 나온다.
- 깃발 버튼으로 신고 → 즉시 이 세션에서 빠지고 서버에서 출제 중단.
- 중간에 나가도 푼 문제는 저장된다.

## 검증 파이프라인 (§4)

| 단계 | 어디서 | 내용 | 실패 시 |
|---|---|---|---|
| 1 입력 확인 | 앱 `mistake/[id]` + `confirm_mistake` | 사용자가 확인한 입력으로만 생성. 미확인 상태면 함수가 거부 | 생성 안 함 |
| 2 구조 검증 | `schemas.to_client_question` | 유형별 필수 항목, 보기 3–5개, 고유성, 인덱스 범위, 빈칸 정확히 1개, 길이 제한 | 폐기 |
| — 개념 연결 | `validate_one` | `concept_id`가 오답의 개념 목록에 있어야 함 | 폐기 |
| 3 정답 재계산 | `recompute.py` | `answer_sympy`를 SymPy로 계산. 객관식은 모든 보기를 계산해 정답과 같은 보기가 **정확히 하나**이고 그게 표시된 정답인지 확인 | 폐기 (LLM 검토 전에 끝남) |
| 4 독립 풀이 | `llm.review` | 생성과 다른 호출이 정답 필드 없이 풀이. 객관식은 보기별 평가 후 방어 가능한 정답 수 보고 | 불일치·복수 정답·모호하면 폐기 |
| 5 원본 일관성 | `llm.review` | 같은 개념인지, 원본에 없는 조건을 추가했는지 | 폐기 |
| 6 신뢰도 | `validate_one` | 재계산 생략 시 −0.05, 검토자 확신도 반영. 0.75 미만 출제 안 함. 통과 3개 미만이면 거절 사유를 넣어 1회 재생성, 그래도 부족하면 원본 재도전만으로 진행 | 미출제 |
| 7 출제 후 감시 | `report_question`, `_monitor_questions` | 신고 즉시 중단. 6회 이상 풀렸는데 정답률 20% 미만 또는 평균 시간이 예상의 4배 초과면 자동 중단 → `reviewQueue` | 중단 + 검토 |

- 비슷한 문제는 생성 단계에서 제거(`dedupe`), 24시간 내 맞힌 문제는 미션에서 제외.
- 모든 판정은 `validationLog`에 기록된다: 통과 여부, 단계별 결과, 폐기 사유, 파이프라인 버전. 이 로그로 AI-generated Question Error Rate를 계산하고 같은 생성 방식의 반복 오류를 찾는다.
- 1단계 4·5를 한 번의 검토 호출로 묶은 이유: 비용·지연을 줄이면서도 "정답을 모르는 별도 호출"이라는 조건은 지킨다.

## 지표 계측 지점 (§16)

| 지표 | 계산 위치 |
|---|---|
| Time from Capture to First Question | `mistakes.createdAt` → 첫 `attempts.answeredAt` |
| Mistake Upload Completion Rate | `uploaded` 대비 `confirmed` 비율 |
| First Session Completion Rate | 첫 `sessions` 문서 존재 여부 |
| Accuracy on Unseen Questions | `attempts.firstExposure == true` 정답률 |
| Mistake Recovery Rate | `mastery.mistakeCount > 0` 중 solid/mastered 비율 |
| AI-generated Question Error Rate | `validationLog` 폐기율 + 출제 후 `reviewQueue` 비율 |
