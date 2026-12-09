# 03 · 데이터 모델

타입 정의: `src/domain/types.ts` (앱), `functions/pipeline/schemas.py` (LLM 출력)

## 세 갈래

| 갈래 | 모델 | 누가 쓰나 |
|---|---|---|
| 원본 | `Mistake` (+ Storage 원본 이미지) | 클라이언트 생성, 이후 함수 |
| 생성 콘텐츠 | `Question` (+ `ValidationRecord`) | 함수만 |
| 학습 기록 | `QuestionAttempt`, `Mastery`, `ReviewSchedule`, `LearningSession` | 함수만 |
| 게임 | `User.progress`(XP·Level·Streak), `Character`, `InventoryItem`, `Achievement`, `Reward` | 함수만 |

모든 `Question`은 정확히 하나의 `mistakeId`와 하나 이상의 `conceptIds`를 가진다.

## Firestore 경로

```
subjects/{subjectId}                    카탈로그, support: supported | coming_soon
concepts/{conceptId}                    'statistics.poisson' 같은 안정적인 slug
users/{uid}                             User
users/{uid}/mistakes/{id}               Mistake
users/{uid}/questions/{id}              Question (+ stats: attempts, correct, totalMs, reports)
users/{uid}/attempts/{id}               QuestionAttempt
users/{uid}/seen/{questionId}           처음 본 문제인지 판단용
users/{uid}/mastery/{conceptId}         Mastery
users/{uid}/schedules/{conceptId}       ReviewSchedule
users/{uid}/sessions/{id}               LearningSession
validationLog/{id}                      검증 판정 전부 (오류율 지표, 프롬프트 개선)
reviewQueue/{id}                        신고·통계 이상으로 중단된 문제
```

## Mistake 상태

```
uploaded → analyzing → needs_confirmation → confirmed → ready
                    ↘ archived (지원 예정 과목)   ↘ failed (읽을 수 없음)
```

- `extracted.*`는 필드마다 `confidence`와 `editedByUser`를 가진다. 0.8 미만은 확인 화면에서 코랄로 강조된다.
- `cause.certainty`는 `confirmed | estimated | unknown`. 모델은 `confirmed`를 낼 수 없고, 사용자 풀이가 없으면 원인은 저장하지 않는다(`unknown`).

## Question 유형

`multiple_choice`, `true_false`, `fill_blank`(키보드 없이 토큰 선택), `arrange_order`, `find_mistake`, `matching`, `retry_original`(원본 재도전, 확인 직후 바로 생성).
각 문제는 사다리 단계 `step`(identify → property → formula → spot_error → compute → apply)과 `estimatedSeconds`(3–60)를 가진다.

## 숙련도 (`src/domain/mastery.ts`)

- 점수 = 100 × (0.6 × **처음 본 문제** 정답률 + 0.3 × 전체 정답률 + 0.1 × 속도), Laplace 보정.
- 처음 본 문제를 3개 이상 맞히기 전에는 69점, 6개 이상 전에는 89점이 상한. 같은 문제 반복만으로는 "정복"에 도달할 수 없다.
- 상태: new · learning · shaky · solid(70+) · mastered(90+). 화면에는 "추정치"임을 함께 적는다.

## 간격 반복 (`src/domain/scheduler.ts`)

- 사다리 0 → 1 → 3 → 7 → 14 → 30일.
- 정답: 한 단계 위로, 빠르면 ease +0.1(최대 2.5). 7일 단계부터 ease를 곱한다.
- 오답: 1일 단계로(0이 아님), ease −0.2(최소 1.0), lapses +1.
- 우선순위: 가장 오래 밀린 개념 → lapses 많은 개념.

## XP · Streak (`src/domain/gamification.ts`)

- 정답 10, 오답도 시도 2, 콤보 3부터 +2씩(최대 +10), 처음 본 문제 정답 +5, 세션 완료 +20, 취약 개념 극복 +30.
- 레벨 n → n+1 필요 XP = round(60 + 40·n^1.35).
- Streak: 하루 빠지면 freeze를 먼저 쓴다. 7일마다 freeze 1개(최대 2). Streak가 끊겨도 XP·아이템은 사라지지 않는다.

## 확장

- 새 과목: `subjects`·`concepts` 문서 추가 + 검증기(`verifier`) 준비 후 `support: supported`.
- 새 문제 유형: `QuestionKind`, `schemas.to_client_question`, `validate._blind_answer_matches`, `QuestionView`, `grade`(TS·Python) 다섯 곳.
