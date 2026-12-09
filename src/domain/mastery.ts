import type { Mastery } from './types.ts';

/**
 * Mastery estimate (master prompt §5).
 *
 * Repeating the same question and getting it right is weak evidence.
 * Getting a question right the *first time you see it* is strong evidence.
 * So the score blends:
 *   - unseen accuracy (weight 0.6) — the "real understanding" signal
 *   - overall accuracy (weight 0.3)
 *   - speed (weight 0.1)
 * and is capped until enough unseen evidence exists. A concept can never be
 * "mastered" from repeats alone.
 */

export interface AttemptSignal {
  correct: boolean;
  firstExposure: boolean;
  responseMs: number;
  estimatedMs: number;
  at: Date;
}

const MIN_UNSEEN_FOR_SOLID = 3;
const MIN_UNSEEN_FOR_MASTERED = 6;

export function emptyMastery(userId: string, conceptId: string): Mastery {
  return {
    userId,
    conceptId,
    score: 0,
    attempts: 0,
    correct: 0,
    unseenAttempts: 0,
    unseenCorrect: 0,
    mistakeCount: 0,
    avgResponseMs: 0,
    lastReviewedAt: null,
    state: 'new',
  };
}

export function applyAttempt(m: Mastery, a: AttemptSignal): Mastery {
  const attempts = m.attempts + 1;
  const correct = m.correct + (a.correct ? 1 : 0);
  const unseenAttempts = m.unseenAttempts + (a.firstExposure ? 1 : 0);
  const unseenCorrect = m.unseenCorrect + (a.firstExposure && a.correct ? 1 : 0);
  const avgResponseMs = Math.round((m.avgResponseMs * m.attempts + a.responseMs) / attempts);

  const next: Mastery = {
    ...m,
    attempts,
    correct,
    unseenAttempts,
    unseenCorrect,
    mistakeCount: m.mistakeCount + (a.correct ? 0 : 1),
    avgResponseMs,
    lastReviewedAt: a.at.toISOString(),
  };
  next.score = computeScore(next, a.estimatedMs);
  next.state = classify(next);
  return next;
}

export function computeScore(m: Mastery, estimatedMs: number): number {
  if (m.attempts === 0) return 0;
  // Laplace smoothing so one lucky answer does not read as 100%.
  const overall = (m.correct + 1) / (m.attempts + 2);
  const unseen = (m.unseenCorrect + 1) / (m.unseenAttempts + 2);
  const speed = estimatedMs > 0 ? clamp(estimatedMs / Math.max(m.avgResponseMs, 1), 0, 1) : 0.5;

  let score = 100 * (0.6 * unseen + 0.3 * overall + 0.1 * speed);

  // Evidence caps — without enough unseen wins the score cannot look like mastery.
  if (m.unseenCorrect < MIN_UNSEEN_FOR_SOLID) score = Math.min(score, 69);
  else if (m.unseenCorrect < MIN_UNSEEN_FOR_MASTERED) score = Math.min(score, 89);

  return Math.round(score);
}

export function classify(m: Mastery): Mastery['state'] {
  if (m.attempts === 0) return 'new';
  if (m.score >= 90) return 'mastered';
  if (m.score >= 70) return 'solid';
  if (m.attempts >= 3 && m.score < 45) return 'shaky';
  return 'learning';
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}
