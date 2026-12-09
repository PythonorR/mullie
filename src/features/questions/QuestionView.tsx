import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import type { AnswerPayload, Question } from '../../domain/types';
import { seededShuffle } from '../../domain/grading';
import { palette, radius, space, stroke } from '../../design/tokens';
import { Txt } from '../../components/Txt';
import { PlayButton } from '../../components/PlayButton';
import { ChoiceTile, type TileState } from './ChoiceTile';

/**
 * Renders one question. The parent (Learning screen) owns the Check button,
 * grading, and feedback; this component only collects a draft answer.
 * `revealed` switches every kind into its "show the truth" state.
 */
export interface QuestionViewProps {
  q: Question;
  draft: AnswerPayload | null;
  setDraft: (a: AnswerPayload | null) => void;
  revealed: boolean;
  /** The parent shows the title itself (in Mullie's speech bubble). */
  hideTitle?: boolean;
}

/** The retry card shows the original problem in its own card, so its title is an instruction instead. */
export function questionTitle(q: Question): string {
  return q.kind === 'retry_original' && !q.choices ? '틀렸던 문제, 종이에 다시 풀어볼까?' : q.prompt;
}

export function QuestionView(props: QuestionViewProps) {
  const { q, hideTitle } = props;
  return (
    <View style={{ gap: space.lg }}>
      {!hideTitle && (
        <Txt variant="title" accessibilityRole="header">
          {questionTitle(q)}
        </Txt>
      )}
      <Body {...props} />
    </View>
  );
}

function Body(p: QuestionViewProps) {
  switch (p.q.kind) {
    case 'multiple_choice':
      return <Choices {...p} choices={p.q.choices} answerIndex={p.q.answerIndex} />;
    case 'retry_original':
      return p.q.choices && p.q.answerIndex !== null ? (
        <Choices {...p} choices={p.q.choices} answerIndex={p.q.answerIndex} />
      ) : (
        <RevealCard {...p} answerText={p.q.answerText} />
      );
    case 'true_false':
      return <TrueFalse {...p} statement={p.q.statement} answer={p.q.answer} />;
    case 'fill_blank':
      return <FillBlank {...p} template={p.q.template} options={p.q.options} answer={p.q.answer} />;
    case 'find_mistake':
      return <FindMistake {...p} lines={p.q.lines} wrong={p.q.wrongLineIndex} />;
    case 'arrange_order':
      return <Arrange {...p} items={p.q.items} />;
    case 'matching':
      return <Matching {...p} pairs={p.q.pairs} />;
  }
}

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function tileState(i: number, chosen: number | null, truth: number, revealed: boolean): TileState {
  if (!revealed) return chosen === i ? 'selected' : 'idle';
  if (i === truth) return 'correct';
  if (i === chosen) return 'wrong';
  return 'dim';
}

function Choices({ q, draft, setDraft, revealed, choices, answerIndex }: QuestionViewProps & { choices: string[]; answerIndex: number }) {
  const chosen = draft?.kind === 'choice' ? draft.index : null;
  return (
    <View style={{ gap: space.sm }}>
      {choices.map((c, i) => (
        <ChoiceTile
          key={`${q.id}-${i}`}
          badge={LETTERS[i]}
          label={c}
          mono
          state={tileState(i, chosen, answerIndex, revealed)}
          disabled={revealed}
          onPress={() => setDraft({ kind: 'choice', index: i })}
        />
      ))}
    </View>
  );
}

function TrueFalse({ draft, setDraft, revealed, statement, answer }: QuestionViewProps & { statement: string; answer: boolean }) {
  const chosen = draft?.kind === 'bool' ? draft.value : null;
  const st = (v: boolean): TileState =>
    !revealed ? (chosen === v ? 'selected' : 'idle') : v === answer ? 'correct' : chosen === v ? 'wrong' : 'dim';
  return (
    <View style={{ gap: space.lg }}>
      <View style={styles.card}>
        <Txt variant="math">{statement}</Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <ChoiceTile label="맞아요  O" state={st(true)} disabled={revealed} onPress={() => setDraft({ kind: 'bool', value: true })} />
        </View>
        <View style={{ flex: 1 }}>
          <ChoiceTile label="아니에요  X" state={st(false)} disabled={revealed} onPress={() => setDraft({ kind: 'bool', value: false })} />
        </View>
      </View>
    </View>
  );
}

function FillBlank({ q, draft, setDraft, revealed, template, options, answer }: QuestionViewProps & { template: string; options: string[]; answer: string }) {
  const chosen = draft?.kind === 'token' ? draft.value : null;
  const shuffled = useMemo(() => seededShuffle(options, q.id), [options, q.id]);
  const [before, after] = template.split('___');
  const filled = revealed ? answer : chosen;
  return (
    <View style={{ gap: space.lg }}>
      <View style={[styles.card, { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }]}>
        <Txt variant="math">{before}</Txt>
        <View style={[styles.blank, filled ? { backgroundColor: revealed ? palette.limeTint : palette.blueTint } : null]}>
          <Txt variant="math">{filled ?? '  ?  '}</Txt>
        </View>
        <Txt variant="math">{after}</Txt>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {shuffled.map((o) => (
          <View key={o} style={{ minWidth: '45%', flexGrow: 1 }}>
            <ChoiceTile
              label={o}
              mono
              disabled={revealed}
              state={!revealed ? (chosen === o ? 'selected' : 'idle') : o === answer ? 'correct' : chosen === o ? 'wrong' : 'dim'}
              onPress={() => setDraft({ kind: 'token', value: o })}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

function FindMistake({ draft, setDraft, revealed, lines, wrong }: QuestionViewProps & { lines: string[]; wrong: number }) {
  const chosen = draft?.kind === 'line' ? draft.index : null;
  return (
    <View style={{ gap: space.xs }}>
      {lines.map((l, i) => (
        <ChoiceTile
          key={i}
          badge={String(i + 1)}
          label={l}
          mono
          disabled={revealed}
          state={tileState(i, chosen, wrong, revealed)}
          onPress={() => setDraft({ kind: 'line', index: i })}
        />
      ))}
    </View>
  );
}

function Arrange({ q, draft, setDraft, revealed, items }: QuestionViewProps & { items: string[] }) {
  const pool = useMemo(() => seededShuffle(items, q.id), [items, q.id]);
  const order = draft?.kind === 'order' ? draft.items : [];
  const remaining = pool.filter((x) => !order.includes(x));
  const update = (next: string[]) => setDraft(next.length ? { kind: 'order', items: next } : null);

  return (
    <View style={{ gap: space.lg }}>
      <View style={[styles.card, { gap: space.xs, minHeight: 64 * items.length * 0.6 }]}>
        {order.length === 0 && !revealed ? (
          <Txt tone="faint">아래에서 순서대로 눌러요</Txt>
        ) : null}
        {(revealed ? items : order).map((x, i) => (
          <Animated.View key={x} entering={FadeIn.duration(150)} layout={LinearTransition.springify()}>
            <ChoiceTile
              badge={String(i + 1)}
              label={x}
              disabled={revealed}
              state={revealed ? (order[i] === x ? 'correct' : 'wrong') : 'selected'}
              onPress={() => update(order.filter((y) => y !== x))}
            />
          </Animated.View>
        ))}
      </View>
      {!revealed && (
        <View style={{ gap: space.xs }}>
          {remaining.map((x) => (
            <Animated.View key={x} layout={LinearTransition.springify()}>
              <ChoiceTile label={x} state="idle" onPress={() => update([...order, x])} />
            </Animated.View>
          ))}
        </View>
      )}
    </View>
  );
}

const PAIR_TINTS = [palette.blueTint, palette.limeTint, '#FFF1C7', palette.coralTint, '#EADCF5'];

function Matching({ q, draft, setDraft, revealed, pairs }: QuestionViewProps & { pairs: { left: string; right: string }[] }) {
  const lefts = useMemo(() => pairs.map((p) => p.left), [pairs]);
  const rights = useMemo(() => seededShuffle(pairs.map((p) => p.right), `${q.id}-r`), [pairs, q.id]);
  const made: [string, string][] = draft?.kind === 'pairs' ? draft.pairs : [];
  const [pendingLeft, setPendingLeft] = useState<string | null>(null);
  const truth = new Map(pairs.map((p) => [p.left, p.right]));

  const pairIndexOf = (side: 0 | 1, v: string) => made.findIndex((m) => m[side] === v);
  const pick = (left: string, right: string) => {
    const next = made.filter(([l, r]) => l !== left && r !== right);
    next.push([left, right]);
    setDraft({ kind: 'pairs', pairs: next });
    setPendingLeft(null);
  };

  const tileFor = (side: 0 | 1, v: string): { state: TileState; tint?: string } => {
    const idx = pairIndexOf(side, v);
    if (revealed) {
      if (idx < 0) return { state: 'dim' };
      const [l, r] = made[idx];
      return { state: truth.get(l) === r ? 'correct' : 'wrong' };
    }
    if (side === 0 && pendingLeft === v) return { state: 'selected' };
    return { state: 'idle', tint: idx >= 0 ? PAIR_TINTS[idx % PAIR_TINTS.length] : undefined };
  };

  return (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <View style={{ flex: 1, gap: space.xs }}>
        {lefts.map((l) => {
          const t = tileFor(0, l);
          return (
            <View key={l} style={t.tint ? { backgroundColor: t.tint, borderRadius: radius.md } : null}>
              <ChoiceTile label={l} state={t.state} disabled={revealed} onPress={() => setPendingLeft(l)} />
            </View>
          );
        })}
      </View>
      <View style={{ flex: 1, gap: space.xs }}>
        {rights.map((r) => {
          const t = tileFor(1, r);
          return (
            <View key={r} style={t.tint ? { backgroundColor: t.tint, borderRadius: radius.md } : null}>
              <ChoiceTile
                label={r}
                mono
                state={t.state}
                disabled={revealed || !pendingLeft}
                onPress={() => pendingLeft && pick(pendingLeft, r)}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Original problem without machine-checkable choices: solve on paper, reveal, self-grade honestly. */
function RevealCard({ q, setDraft, revealed, answerText }: QuestionViewProps & { answerText: string }) {
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: space.md }}>
      <View style={styles.card}>
        <Txt variant="caption" tone="muted">
          원래 틀렸던 문제
        </Txt>
        <Txt variant="math">{q.prompt}</Txt>
      </View>
      {shown || revealed ? (
        <Animated.View entering={FadeIn} style={{ gap: space.sm }}>
          <View style={[styles.card, { backgroundColor: palette.limeTint }]}>
            <Txt variant="caption" tone="muted">
              정답
            </Txt>
            <Txt variant="math">{answerText}</Txt>
          </View>
          {!revealed && (
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <PlayButton style={{ flex: 1 }} tone="retry" size="sm" label="한 번 더" onPress={() => setDraft({ kind: 'self_grade', correct: false })} />
              <PlayButton style={{ flex: 1 }} size="sm" label="맞혔어요" onPress={() => setDraft({ kind: 'self_grade', correct: true })} />
            </View>
          )}
        </Animated.View>
      ) : (
        <PlayButton tone="info" label="풀었으면 정답 보기" onPress={() => setShown(true)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.paper,
    borderRadius: radius.lg,
    borderWidth: stroke.width,
    borderColor: stroke.color,
    padding: space.md,
    gap: space.xxs,
  },
  blank: {
    minWidth: 56,
    marginHorizontal: 4,
    paddingHorizontal: 8,
    borderBottomWidth: 3,
    borderColor: stroke.color,
    borderRadius: 6,
    alignItems: 'center',
  },
});
