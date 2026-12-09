import type { AnswerPayload, Question } from './types.ts';

/** Client-side grading. The server re-grades on write (functions/main.py) so XP can't be forged. */
export function grade(q: Question, a: AnswerPayload): boolean {
  switch (q.kind) {
    case 'multiple_choice':
      return a.kind === 'choice' && a.index === q.answerIndex;
    case 'true_false':
      return a.kind === 'bool' && a.value === q.answer;
    case 'fill_blank':
      return a.kind === 'token' && normalize(a.value) === normalize(q.answer);
    case 'arrange_order':
      return a.kind === 'order' && a.items.length === q.items.length && a.items.every((x, i) => x === q.items[i]);
    case 'find_mistake':
      return a.kind === 'line' && a.index === q.wrongLineIndex;
    case 'matching': {
      if (a.kind !== 'pairs' || a.pairs.length !== q.pairs.length) return false;
      const truth = new Map(q.pairs.map((p) => [p.left, p.right]));
      return a.pairs.every(([l, r]) => truth.get(l) === r);
    }
    case 'retry_original':
      if (q.choices && q.answerIndex !== null) return a.kind === 'choice' && a.index === q.answerIndex;
      return a.kind === 'self_grade' && a.correct;
  }
}

function normalize(s: string) {
  return s.replace(/\s+/g, '').toLowerCase();
}

/** Deterministic shuffle so a question looks the same if the screen re-renders. */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  // Never present an arrange-order puzzle already solved.
  if (out.length > 1 && out.every((x, i) => x === items[i])) [out[0], out[1]] = [out[1], out[0]];
  return out;
}
