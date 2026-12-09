import type { ReviewSchedule } from './types.ts';

/**
 * Spaced repetition (master prompt §6).
 *
 * Base ladder: 0d (right after the mistake) → 1 → 3 → 7 → 14 → 30 days.
 * - A correct review climbs one rung, and ease grows slightly, so stable
 *   concepts drift further apart over time.
 * - A wrong review drops back to rung 1 (tomorrow) — not rung 0 — so one slip
 *   does not wipe out progress, and ease shrinks so the concept comes up more often.
 * - Slow-but-correct answers climb, but without an ease bonus.
 */
export const REVIEW_LADDER_DAYS = [0, 1, 3, 7, 14, 30] as const;

const DAY_MS = 86_400_000;
const MIN_EASE = 1;
const MAX_EASE = 2.5;

export interface ReviewOutcome {
  correct: boolean;
  /** True when the answer took noticeably longer than the question's estimate. */
  slow: boolean;
}

export function initialSchedule(userId: string, conceptId: string, now: Date): ReviewSchedule {
  return {
    userId,
    conceptId,
    stage: 0,
    ease: 1.3,
    dueAt: now.toISOString(),
    lapses: 0,
  };
}

export function nextSchedule(s: ReviewSchedule, outcome: ReviewOutcome, now: Date): ReviewSchedule {
  const last = REVIEW_LADDER_DAYS.length - 1;
  let { stage, ease, lapses } = s;

  if (outcome.correct) {
    stage = Math.min(stage + 1, last);
    if (!outcome.slow) ease = Math.min(MAX_EASE, ease + 0.1);
  } else {
    stage = Math.min(1, stage);
    ease = Math.max(MIN_EASE, ease - 0.2);
    lapses += 1;
  }

  const baseDays = REVIEW_LADDER_DAYS[stage];
  // Ease only stretches intervals once the user is past the first few rungs.
  const days = stage >= 3 ? Math.round(baseDays * ease) : baseDays;
  return { ...s, stage, ease: round2(ease), lapses, dueAt: new Date(now.getTime() + days * DAY_MS).toISOString() };
}

export function isDue(s: ReviewSchedule, now: Date): boolean {
  return new Date(s.dueAt).getTime() <= now.getTime();
}

/** Most overdue first; ties broken by more lapses (weaker concept) first. */
export function sortByPriority(list: ReviewSchedule[], now: Date): ReviewSchedule[] {
  return [...list]
    .filter((s) => isDue(s, now))
    .sort((a, b) => {
      const d = new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      return d !== 0 ? d : b.lapses - a.lapses;
    });
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
