# 01 · 아키텍처

## 원칙

1. **게임이 먼저, AI는 엔진.** 앱 화면에는 "AI"가 등장하지 않는다. 모델 호출은 전부 서버(Cloud Functions) 안에서만 일어난다.
2. **사용자의 오답에서만 문제를 만든다.** 범용 문제, 스타터 콘텐츠, 랜덤 퀴즈는 없다. 오답이 없으면 Home이 "오답 찍기"를 보여준다.
3. **검증되지 않은 문제는 보여주지 않는다.** 문제 수가 적은 편이 틀린 문제를 보여주는 것보다 낫다.
4. **학습 결과는 서버가 결정한다.** 클라이언트 채점은 즉각적인 피드백용이고, XP·숙련도·복습 일정은 서버가 다시 채점해서 저장한다.
5. **데모 데이터와 실제 데이터는 섞이지 않는다.** 모든 레코드에 `origin: 'user' | 'demo'`가 있고, Firestore 저장소는 `demo` 레코드 쓰기를 거부한다.

## 구성

```
┌──────────────── 모바일 앱 (Expo / React Native / TypeScript) ────────────────┐
│ src/app/            Expo Router 화면 (Home, Capture, Play, Progress, Profile,  │
│                     Learning, Session Complete, Onboarding, Mistake flow)      │
│ src/components/     Mullie 캐릭터, PlayButton, ProgressBar, 커스텀 아이콘         │
│ src/features/       문제 유형별 렌더러 (6종 + 원본 재도전)                          │
│ src/domain/         순수 로직: 타입, 채점, 숙련도, 간격 반복, XP·Streak, 미션 구성   │
│ src/data/           MullieRepo 인터페이스 → firebaseRepo | demoRepo              │
│ src/design/         디자인 토큰, 수식 표기                                         │
└───────────────┬────────────────────────────────────────────────────────────────┘
                │ Firebase Auth / Firestore / Storage / Callable Functions
┌───────────────▼──────────── Cloud Functions (Python 3.13) ─────────────────────┐
│ main.py            트리거와 callable: 분석 → 확인 → 생성·검증 → 세션 제출          │
│ pipeline/llm.py    모델 호출 3종 (분석 / 생성 / 독립 검토), 구조화 출력             │
│ pipeline/schemas   LLM 출력 스키마 + 앱 형태로의 엄격한 구조 검증                    │
│ pipeline/recompute SymPy로 정답 재계산 (허용 토큰 화이트리스트 후 평가)             │
│ pipeline/validate  검증 단계 오케스트레이션, 신뢰도, 로그                           │
│ game.py            서버 기준 XP·숙련도·복습 규칙 (TS domain과 같은 테스트 벡터)      │
└────────────────────────────────────────────────────────────────────────────────┘
```

## 왜 이렇게 나눴나

- **`src/domain`은 React와 Firebase를 모른다.** 그래서 Node 테스트로 바로 검증할 수 있고, 데모 저장소와 화면이 같은 규칙을 쓴다.
- **서버 함수는 Python이다.** 검증 파이프라인의 핵심인 정답 재계산을 SymPy로 하기 위해서다. 같은 게임 규칙이 TS와 Python에 한 번씩 있으므로, 두 쪽 테스트가 같은 값(XP, 레벨 곡선, Streak, 숙련도 상한, 복습 단계)을 고정한다. 규칙을 바꿀 때는 두 파일과 두 테스트를 함께 바꾼다.
- **화면은 `repo`만 안다.** `EXPO_PUBLIC_MULLIE_DEMO=1`이면 메모리 데모 저장소, 아니면 Firebase. 데모 모드에서는 모든 화면 상단에 노란 DEMO 띠가 보인다. 프로덕션 빌드에서 Firebase 설정이 없으면 조용히 데모로 넘어가지 않고 시작 시 에러를 낸다.

## 보안

- Anthropic API 키는 Secret Manager(`firebase functions:secrets:set ANTHROPIC_API_KEY`)에만 있다. 앱에는 Firebase 공개 식별자만 들어간다.
- Firestore 규칙: 클라이언트는 자기 프로필 생성·일부 수정과 `status: 'uploaded'` 오답 생성만 할 수 있다. 문제, 시도 기록, 숙련도, 일정, 세션, XP는 함수만 쓴다.
- Storage 규칙: `users/{uid}/mistakes/...`에 본인만, 이미지·PDF, 10MB 이하.
- 모델이 만든 SymPy 식은 신뢰하지 않는 입력으로 다룬다. 허용 함수·토큰 화이트리스트, 길이·리터럴 크기·거듭제곱 횟수 제한을 통과해야 파싱한다.
- `delete_my_data`가 업로드 원본과 모든 하위 문서를 지운다.

## 모델 사용

| 호출 | 목적 | effort |
|---|---|---|
| `analyze_mistake` | 사진/텍스트 읽기, 개념·원인 추정 | medium |
| `generate` | 확인된 오답으로 마이크로러닝 사다리 생성 | high |
| `review` | 정답을 모르는 상태에서 풀기 + 복수 정답·원본 일관성 판단 | high |

모두 `claude-opus-5-5`, adaptive thinking, 구조화 출력(`output_format=<pydantic>`), 서버 측 fallback(`fallbacks="default"`)을 쓴다. 생성과 검토는 다른 호출이라 검토자는 생성자의 정답을 보지 못한다.
