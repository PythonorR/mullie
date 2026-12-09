import type { LadderStep, Mastery, Question, ReviewSchedule } from './types.ts';
import { sortByPriority } from './scheduler.ts';

/**
 * Daily Mission builder (master prompt §7).
 *
 * Picks 3–5 minutes of play, built only from the user's own mistakes:
 *   1. due concepts, most overdue / weakest first
 *   2. within a concept, walk the micro-learning ladder in order
 *   3. never repeat a question answered correctly in the last 24h
 *   4. if nothing is due, fall back to the weakest concepts
 * Returns [] when the user has no questions → Home shows "오답 등록하기" instead.
 */

const LADDER: LadderStep[] = ['identify', 'property', 'formula', 'spot_error', 'compute', 'apply'];
const TARGET_SECONDS = 210; // ~3.5 min
const MAX_QUESTIONS = 12;

export interface PlanInput {
  now: Date;
  questions: Question[]; // active + validated only
  schedules: ReviewSchedule[];
  mastery: Mastery[];
  recentCorrectIds: Set<string>;
}

export function planDailyMission(input: PlanInput): Question[] {
  const pool = input.questions.filter(
    (q) => q.status === 'active' && q.validation.passed && !input.recentCorrectIds.has(q.id),
  );
  if (pool.length === 0) return [];

  const due = sortByPriority(input.schedules, input.now).map((s) => s.conceptId);
  const weakest = [...input.mastery].sort((a, b) => a.score - b.score).map((m) => m.conceptId);
  const order = unique([...due, ...weakest, ...pool.flatMap((q) => q.conceptIds)]);

  const picked: Question[] = [];
  let seconds = 0;
  for (const conceptId of order) {
    const ladder = pool
      .filter((q) => q.conceptIds[0] === conceptId && !picked.includes(q))
      .sort((a, b) => LADDER.indexOf(a.step) - LADDER.indexOf(b.step));
    for (const q of ladder.slice(0, 4)) {
      if (seconds + q.estimatedSeconds > TARGET_SECONDS * 1.3 || picked.length >= MAX_QUESTIONS) break;
      picked.push(q);
      seconds += q.estimatedSeconds;
    }
    if (seconds >= TARGET_SECONDS || picked.length >= MAX_QUESTIONS) break;
  }
  return picked;
}

export function estimateMinutes(qs: Question[]): number {
  return Math.max(1, Math.round(qs.reduce((s, q) => s + q.estimatedSeconds, 0) / 60));
}

function unique<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}
