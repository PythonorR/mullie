import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Mullie } from '../../components/Mullie';
import { PlayButton } from '../../components/PlayButton';
import { Screen } from '../../components/Screen';
import { Txt } from '../../components/Txt';
import { palette, radius, space, stroke } from '../../design/tokens';
import { LOW_CONFIDENCE, type ExtractedField, type Mistake, type MistakeCause } from '../../domain/types';
import { repo } from '../../data';

const CAUSE_KO: Record<MistakeCause, string> = {
  conceptual: '개념을 헷갈렸어요',
  calculation: '계산 실수',
  formula: '공식을 잘못 썼어요',
  reading: '문제를 잘못 읽었어요',
  logic: '풀이 논리가 꼬였어요',
  memory: '기억이 안 났어요',
  careless: '깜빡 실수',
};

/**
 * Mistake analysis → confirmation → first question (§3, §4 step 1, §4 생성 대기 시간 처리).
 * The user always sees and can fix what was read before anything is generated.
 */
export default function MistakeFlow() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [m, setM] = useState<Mistake | null>(null);
  useEffect(() => repo.watchMistake(id, setM), [id]);

  if (!m || m.status === 'uploaded' || m.status === 'analyzing') return <Analyzing />;
  if (m.status === 'needs_confirmation' && m.extracted) return <Confirm m={m} />;
  if (m.status === 'archived') return <Archived />;
  if (m.status === 'failed') return <Failed />;
  return <Ready m={m} />;
}

function Analyzing() {
  const steps = ['문제 읽는 중', '어떤 개념인지 찾는 중', '어디서 꼬였는지 보는 중'];
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => Math.min(x + 1, steps.length - 1)), 1100);
    return () => clearInterval(t);
  }, [steps.length]);
  return (
    <Screen scroll={false} style={{ justifyContent: 'center', alignItems: 'center' }}>
      <Mullie size={160} mood="thinking" />
      <View style={{ gap: space.xs, alignItems: 'center' }}>
        {steps.map((s, k) => (
          <Animated.View key={s} entering={FadeInDown.delay(k * 100)}>
            <Txt variant={k === i ? 'heading' : 'body'} tone={k <= i ? 'default' : 'faint'}>
              {k < i ? '✓ ' : ''}
              {s}
            </Txt>
          </Animated.View>
        ))}
      </View>
    </Screen>
  );
}

function Confirm({ m }: { m: Mistake }) {
  const ex = m.extracted!;
  const [problem, setProblem] = useState(ex.problemText.value);
  const [answer, setAnswer] = useState(ex.correctAnswer.value);
  const [mine, setMine] = useState(ex.userAnswer?.value ?? '');
  const [work, setWork] = useState(ex.userWork?.value ?? '');
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    await repo.confirmMistake(m.id, {
      problemText: problem,
      correctAnswer: answer,
      userAnswer: mine || null,
      userWork: work || null,
      subjectId: m.subjectId ?? 'unknown',
      conceptIds: m.conceptIds,
    });
    setBusy(false);
  }

  return (
    <Screen footer={<PlayButton size="lg" label="맞아요, 시작!" disabled={busy || !problem.trim() || !answer.trim()} onPress={confirm} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Mullie size={72} mood="encourage" reaction={1} />
        <Txt variant="heading" style={{ flex: 1 }}>
          이렇게 읽었어. 틀린 데 있으면 고쳐줘!
        </Txt>
      </View>

      <Field label="문제" field={ex.problemText} value={problem} onChange={setProblem} multiline />
      <Field label="정답" field={ex.correctAnswer} value={answer} onChange={setAnswer} />
      <Field label="내 답" field={ex.userAnswer} value={mine} onChange={setMine} />
      <Field label="내 풀이" field={ex.userWork} value={work} onChange={setWork} multiline />

      {m.cause.value && (
        <View style={styles.cause}>
          <Txt variant="label" tone="muted">
            {m.cause.certainty === 'estimated' ? '아마도…' : '틀린 이유'}
          </Txt>
          <Txt variant="bodyStrong">{CAUSE_KO[m.cause.value]}</Txt>
          {m.cause.rationale && <Txt variant="caption" tone="muted">{m.cause.rationale}</Txt>}
          {m.cause.certainty === 'estimated' && (
            <Txt variant="caption" tone="faint">
              풀이를 보고 짐작한 거예요. 문제를 풀면서 더 정확히 알아볼게요.
            </Txt>
          )}
        </View>
      )}
    </Screen>
  );
}

function Field({
  label,
  field,
  value,
  onChange,
  multiline,
}: {
  label: string;
  field: ExtractedField<string> | null;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
}) {
  const unsure = field ? field.confidence < LOW_CONFIDENCE : false;
  return (
    <View style={{ gap: space.xxs }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt variant="label">{label}</Txt>
        {unsure && (
          <Txt variant="caption" style={{ color: palette.coralDeep }}>
            글씨가 흐려요 · 확인해줘
          </Txt>
        )}
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        placeholder="없으면 비워둬도 돼요"
        placeholderTextColor={palette.inkFaint}
        style={[styles.input, unsure && { backgroundColor: palette.coralTint }, multiline && { minHeight: 84 }]}
      />
    </View>
  );
}

function Ready({ m }: { m: Mistake }) {
  const preparing = m.status === 'confirmed';
  return (
    <Screen
      scroll={false}
      style={{ justifyContent: 'center', alignItems: 'center' }}
      footer={
        <PlayButton
          size="lg"
          label="바로 다시 풀기"
          onPress={() => router.replace({ pathname: '/session', params: { mode: 'revenge', mistakeId: m.id } })}
        />
      }
    >
      <Animated.View entering={FadeIn} style={{ alignItems: 'center', gap: space.md }}>
        <Mullie size={170} mood="happy" reaction={1} />
        <Txt variant="title" style={{ textAlign: 'center' }}>
          한 번 더 해볼까?
        </Txt>
        <Txt tone="muted" style={{ textAlign: 'center' }}>
          {preparing ? '원래 문제부터 다시 풀어보자.\n그동안 연습 문제를 만들어둘게.' : '연습 문제까지 준비됐어!'}
        </Txt>
      </Animated.View>
    </Screen>
  );
}

function Archived() {
  return (
    <Screen scroll={false} style={{ justifyContent: 'center', alignItems: 'center' }} footer={<PlayButton label="홈으로" onPress={() => router.replace('/(tabs)')} />}>
      <Mullie size={140} mood="encourage" reaction={1} />
      <Txt variant="title" style={{ textAlign: 'center' }}>
        잘 보관해뒀어요
      </Txt>
      <Txt tone="muted" style={{ textAlign: 'center' }}>
        이 과목은 아직 문제를 만들 수 없어요.{'\n'}지원이 시작되면 바로 알려줄게요.
      </Txt>
    </Screen>
  );
}

function Failed() {
  return (
    <Screen scroll={false} style={{ justifyContent: 'center', alignItems: 'center' }} footer={<PlayButton tone="retry" label="다시 찍기" onPress={() => router.replace('/(tabs)/capture')} />}>
      <Mullie size={140} mood="encourage" reaction={1} />
      <Txt variant="title" style={{ textAlign: 'center' }}>
        글씨를 잘 못 읽었어요
      </Txt>
      <Txt tone="muted" style={{ textAlign: 'center' }}>
        조금 더 밝은 곳에서 한 번 더 찍어줄래요?
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: stroke.width,
    borderColor: stroke.color,
    borderRadius: radius.md,
    backgroundColor: palette.paper,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    fontSize: 17,
    lineHeight: 24,
    color: palette.ink,
    textAlignVertical: 'top',
  },
  cause: {
    borderWidth: stroke.width,
    borderColor: stroke.color,
    borderRadius: radius.md,
    backgroundColor: palette.blueTint,
    padding: space.md,
    gap: 2,
  },
});
