/**
 * ⚠️ DEMO DATA — NOT USER CONTENT.
 *
 * Used only when EXPO_PUBLIC_MULLIE_DEMO=1 (design reviews, screenshots, tests).
 * Real users never see this: the product rule is "every question comes from
 * the user's own mistakes" (master prompt §2). Every record has origin: 'demo',
 * and the Firestore repository refuses to write anything with that origin.
 *
 * Scenario: a university student missed a Poisson-distribution question.
 */
import type { Concept, Mistake, Question, ValidationRecord } from '../../domain/types.ts';

const NOW = '2026-12-09T09:00:00.000Z';
const validated: ValidationRecord = {
  passed: true,
  confidence: 0.97,
  checks: { schema: 'pass', recompute: 'pass', independent_solve: 'pass', single_answer: 'pass', source_consistency: 'pass' },
  rejectReason: null,
  pipelineVersion: 'demo',
};

export const DEMO_CONCEPTS: Concept[] = [
  { id: 'statistics.poisson', subjectId: 'statistics', name: { ko: '포아송 분포', en: 'Poisson Distribution' }, parentId: 'statistics.random_variables', prerequisiteIds: ['statistics.basic_probability'], relatedIds: ['statistics.binomial'] },
  { id: 'statistics.binomial', subjectId: 'statistics', name: { ko: '이항 분포', en: 'Binomial Distribution' }, parentId: 'statistics.random_variables', prerequisiteIds: ['statistics.basic_probability'], relatedIds: ['statistics.poisson'] },
  { id: 'statistics.basic_probability', subjectId: 'statistics', name: { ko: '기본 확률', en: 'Basic Probability' }, parentId: null, prerequisiteIds: [], relatedIds: [] },
];

export const DEMO_MISTAKE: Mistake = {
  id: 'demo-mistake-1',
  userId: 'demo-user',
  source: 'camera',
  storagePaths: [],
  status: 'ready',
  subjectId: 'statistics',
  conceptIds: ['statistics.poisson'],
  prerequisiteConceptIds: ['statistics.basic_probability'],
  problemType: 'probability_computation',
  difficulty: 3,
  extracted: {
    problemText: { value: '한 콜센터에 시간당 평균 3통의 전화가 온다. 1시간 동안 정확히 2통이 올 확률은?', confidence: 0.96, editedByUser: false },
    correctAnswer: { value: '9e^{-3}/2 ≈ 0.224', confidence: 0.93, editedByUser: false },
    officialSolution: null,
    userAnswer: { value: '0.149', confidence: 0.71, editedByUser: false },
    userWork: { value: 'P = 3^2 e^{-3} / 3!', confidence: 0.64, editedByUser: false },
  },
  cause: { value: 'formula', certainty: 'estimated', rationale: '분모에 k! 대신 λ!를 사용한 것으로 보여요.' },
  overcome: false,
  createdAt: NOW,
  confirmedAt: NOW,
  origin: 'demo',
};

const base = {
  mistakeId: DEMO_MISTAKE.id,
  conceptIds: ['statistics.poisson'],
  difficulty: 2 as const,
  validation: validated,
  status: 'active' as const,
  createdAt: NOW,
  origin: 'demo' as const,
};

export const DEMO_QUESTIONS: Question[] = [
  {
    ...base, id: 'dq1', kind: 'multiple_choice', step: 'identify', estimatedSeconds: 12,
    prompt: '"시간당 평균 3통"처럼 일정 시간 동안 일어나는 사건 수를 셀 때 어울리는 분포는?',
    choices: ['이항 분포', '포아송 분포', '정규 분포', '균등 분포'],
    answerIndex: 1,
    explanation: '평균 발생률 λ만 주어지고, 정해진 구간에서 사건 수를 세면 포아송이에요.',
  },
  {
    ...base, id: 'dq2', kind: 'true_false', step: 'property', estimatedSeconds: 8,
    prompt: '맞을까, 틀릴까?',
    statement: '포아송 분포에서는 평균과 분산이 모두 λ이다.',
    answer: true,
    explanation: 'E[X] = Var(X) = λ. 포아송의 대표적인 성질이에요.',
  },
  {
    ...base, id: 'dq3', kind: 'fill_blank', step: 'formula', estimatedSeconds: 15,
    prompt: '빈칸에 들어갈 것을 골라요.',
    template: 'P(X = k) = λ^k · e^{-λ} / ___',
    options: ['k!', 'λ!', 'k', 'λ^k'],
    answer: 'k!',
    explanation: '분모는 사건 수 k의 계승, k! 이에요. 원래 풀이에서는 이 부분이 λ!로 바뀌어 있었어요.',
  },
  {
    ...base, id: 'dq4', kind: 'find_mistake', step: 'spot_error', estimatedSeconds: 18,
    prompt: '어느 줄이 잘못됐을까요?',
    lines: ['λ = 3, k = 2', 'P(X=2) = 3² · e^{-3} / 3!', '= 9 · 0.0498 / 6', '≈ 0.075'],
    wrongLineIndex: 1,
    explanation: '분모가 3!이 아니라 2!이어야 해요. k = 2니까요.',
  },
  {
    ...base, id: 'dq5', kind: 'arrange_order', step: 'compute', estimatedSeconds: 20,
    prompt: '계산 순서대로 정렬해요.',
    items: ['λ와 k 찾기', 'λ^k 계산', 'e^{-λ} 곱하기', 'k!로 나누기'],
    explanation: 'λ = 3, k = 2 → 9 → 9e^{-3} → 9e^{-3}/2 ≈ 0.224',
  },
  {
    ...base, id: 'dq6', kind: 'matching', step: 'property', estimatedSeconds: 20, conceptIds: ['statistics.binomial'],
    prompt: '분포와 모수를 연결해요.',
    pairs: [
      { left: '포아송', right: 'λ' },
      { left: '이항', right: 'n, p' },
      { left: '정규', right: 'μ, σ' },
    ],
    explanation: '포아송은 λ 하나, 이항은 시행 수 n과 성공 확률 p, 정규는 평균과 표준편차예요.',
  },
  {
    ...base, id: 'dq7', kind: 'multiple_choice', step: 'apply', estimatedSeconds: 25, difficulty: 3,
    prompt: '버스가 10분에 평균 2대 온다. 10분 동안 한 대도 오지 않을 확률은?',
    choices: ['e^{-2}', '2e^{-2}', '1 − e^{-2}', 'e^{-1}'],
    answerIndex: 0,
    explanation: 'k = 0이면 λ^0/0! = 1 이라서 P = e^{-λ} = e^{-2} ≈ 0.135',
  },
];
