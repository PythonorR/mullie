import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialSchedule, nextSchedule, REVIEW_LADDER_DAYS } from '../scheduler.ts';
import { applyAttempt, emptyMastery } from '../mastery.ts';
import { levelFromXp, updateStreak, xpForAnswer, XP } from '../gamification.ts';
import { grade, seededShuffle } from '../grading.ts';
import { planDailyMission } from '../session.ts';
import { DEMO_QUESTIONS } from '../../data/demo/demoContent.ts';

const NOW = new Date('2026-12-09T09:00:00Z');
const days = (iso: string) => Math.round((Date.parse(iso) - NOW.getTime()) / 86_400_000);

test('scheduler climbs the ladder on correct answers', () => {
  let s = initialSchedule('u', 'c', NOW);
  const seen: number[] = [];
  for (let i = 0; i < 3; i++) {
    s = nextSchedule(s, { correct: true, slow: false }, NOW);
    seen.push(days(s.dueAt));
  }
  assert.deepEqual(seen, [REVIEW_LADDER_DAYS[1], REVIEW_LADDER_DAYS[2], Math.round(7 * s.ease)]);
});

test('scheduler drops to tomorrow (not zero) on a lapse', () => {
  let s = initialSchedule('u', 'c', NOW);
  for (let i = 0; i < 4; i++) s = nextSchedule(s, { correct: true, slow: false }, NOW);
  const before = s.ease;
  s = nextSchedule(s, { correct: false, slow: false }, NOW);
  assert.equal(s.stage, 1);
  assert.equal(days(s.dueAt), 1);
  assert.ok(s.ease < before);
  assert.equal(s.lapses, 1);
});

test('mastery cannot be reached by repeating seen questions', () => {
  let m = emptyMastery('u', 'c');
  for (let i = 0; i < 50; i++) {
    m = applyAttempt(m, { correct: true, firstExposure: false, responseMs: 3000, estimatedMs: 10000, at: NOW });
  }
  assert.ok(m.score <= 69, `score ${m.score} should be capped`);
  assert.notEqual(m.state, 'mastered');
});

test('mastery rises with unseen correct answers', () => {
  let m = emptyMastery('u', 'c');
  for (let i = 0; i < 8; i++) {
    m = applyAttempt(m, { correct: true, firstExposure: true, responseMs: 5000, estimatedMs: 10000, at: NOW });
  }
  assert.ok(m.score >= 80, `score ${m.score}`);
});

test('wrong answers still earn XP, combos add a capped bonus', () => {
  assert.equal(xpForAnswer({ correct: false, combo: 0, firstExposure: true }), XP.wrongButTried);
  assert.equal(xpForAnswer({ correct: true, combo: 1, firstExposure: false }), XP.correct);
  assert.equal(xpForAnswer({ correct: true, combo: 100, firstExposure: false }), XP.correct + XP.comboBonusCap);
});

test('level curve is monotonic', () => {
  let prev = 1;
  for (let xp = 0; xp < 5000; xp += 50) {
    const { level } = levelFromXp(xp);
    assert.ok(level >= prev);
    prev = level;
  }
});

test('streak uses a freeze before resetting', () => {
  const base = { current: 5, longest: 5, lastActiveDay: '2026-12-07', freezes: 1 };
  const r = updateStreak(base, '2026-12-09');
  assert.equal(r.usedFreeze, true);
  assert.equal(r.streak.current, 6);
  const reset = updateStreak({ ...base, freezes: 0 }, '2026-12-09');
  assert.equal(reset.streak.current, 1);
  assert.equal(reset.streak.longest, 5);
});

test('grading handles every question kind in the demo set', () => {
  for (const q of DEMO_QUESTIONS) {
    const a =
      q.kind === 'multiple_choice' ? { kind: 'choice' as const, index: q.answerIndex }
      : q.kind === 'true_false' ? { kind: 'bool' as const, value: q.answer }
      : q.kind === 'fill_blank' ? { kind: 'token' as const, value: q.answer }
      : q.kind === 'arrange_order' ? { kind: 'order' as const, items: q.items }
      : q.kind === 'find_mistake' ? { kind: 'line' as const, index: q.wrongLineIndex }
      : q.kind === 'matching' ? { kind: 'pairs' as const, pairs: q.pairs.map((p) => [p.left, p.right] as [string, string]) }
      : { kind: 'self_grade' as const, correct: true };
    assert.equal(grade(q, a), true, q.id);
  }
});

test('seeded shuffle is stable and never returns the solved order', () => {
  const items = ['a', 'b', 'c'];
  assert.deepEqual(seededShuffle(items, 'x'), seededShuffle(items, 'x'));
  assert.notDeepEqual(seededShuffle(items, 'x'), items);
});

test('daily mission is empty without questions and ordered by ladder', () => {
  assert.deepEqual(planDailyMission({ now: NOW, questions: [], schedules: [], mastery: [], recentCorrectIds: new Set() }), []);
  const plan = planDailyMission({ now: NOW, questions: DEMO_QUESTIONS, schedules: [], mastery: [], recentCorrectIds: new Set() });
  assert.ok(plan.length > 0);
  const ladder = ['identify', 'property', 'formula', 'spot_error', 'compute', 'apply'];
  const idx = plan.filter((q) => q.conceptIds[0] === plan[0].conceptIds[0]).map((q) => ladder.indexOf(q.step));
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b));
});

import { prettyMath } from '../../design/prettyMath.ts';
test('prettyMath turns caret powers into superscripts', () => {
  assert.equal(prettyMath('9e^{-3}/2'), '9e⁻³/2');
  assert.equal(prettyMath('λ^k · e^{-λ}'), 'λᵏ · e^{-λ}'); // no true superscript λ → left as typed
  assert.equal(prettyMath('x^{ab+Q}'), 'x^{ab+Q}'); // Q has no superscript → untouched
});
