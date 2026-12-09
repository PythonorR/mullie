import type { StreakState } from './types.ts';

/**
 * XP, levels, combos and streaks (master prompt §8).
 *
 * Design rules encoded here:
 * - Wrong answers still earn a little XP ("다시 도전" is progress, not failure).
 * - Overcoming a past mistake pays more than answering an easy repeat.
 * - Missing a day spends a freeze before it touches the streak, and losing a
 *   streak never takes XP or items away.
 */

export const XP = {
  correct: 10,
  wrongButTried: 2,
  comboBonusPerStep: 2, // +2 per combo step beyond 2, capped
  comboBonusCap: 10,
  firstTryUnseen: 5, // correct on a never-seen question
  mistakeOvercome: 30, // concept from a past mistake moved to solid
  sessionComplete: 20,
} as const;

export function xpForAnswer(opts: { correct: boolean; combo: number; firstExposure: boolean }): number {
  if (!opts.correct) return XP.wrongButTried;
  const comboBonus = Math.min(XP.comboBonusCap, Math.max(0, opts.combo - 2) * XP.comboBonusPerStep);
  return XP.correct + comboBonus + (opts.firstExposure ? XP.firstTryUnseen : 0);
}

/** XP needed to go from `level` to `level + 1`. Gentle curve so early levels come fast. */
export function xpToNext(level: number): number {
  return Math.round(60 + 40 * Math.pow(level, 1.35));
}

export function levelFromXp(totalXp: number): { level: number; into: number; needed: number } {
  let level = 1;
  let remaining = totalXp;
  while (remaining >= xpToNext(level)) {
    remaining -= xpToNext(level);
    level += 1;
  }
  return { level, into: remaining, needed: xpToNext(level) };
}

/** `today` and `lastActiveDay` are local calendar dates, YYYY-MM-DD. */
export function updateStreak(s: StreakState, today: string): { streak: StreakState; usedFreeze: boolean } {
  if (s.lastActiveDay === today) return { streak: s, usedFreeze: false };

  const gap = s.lastActiveDay ? daysBetween(s.lastActiveDay, today) : Infinity;
  let current: number;
  let freezes = s.freezes;
  let usedFreeze = false;

  if (gap === 1) current = s.current + 1;
  else if (gap === 2 && freezes > 0) {
    freezes -= 1;
    usedFreeze = true;
    current = s.current + 1;
  } else current = 1;

  // A new freeze every 7 days of streak, max 2 banked.
  if (current % 7 === 0) freezes = Math.min(2, freezes + 1);

  return {
    streak: { current, longest: Math.max(s.longest, current), lastActiveDay: today, freezes },
    usedFreeze,
  };
}

export function daysBetween(a: string, b: string): number {
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

export function localDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
