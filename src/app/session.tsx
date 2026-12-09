import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInUp,
  SlideInDown,
  SlideInRight,
  SlideOutLeft,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconCheck, IconClose, IconFlag, IconRetry } from '../components/Icons';
import { Mullie, type MullieMood } from '../components/Mullie';
import { PlayButton } from '../components/PlayButton';
import { ProgressBar } from '../components/ProgressBar';
import { DemoBanner } from '../components/Screen';
import { Txt } from '../components/Txt';
import { color, layout, motion, palette, radius, space, stroke } from '../design/tokens';
import { xpForAnswer } from '../domain/gamification';
import { grade } from '../domain/grading';
import type { AnswerPayload, GameMode, Question } from '../domain/types';
import { QuestionView, questionTitle } from '../features/questions/QuestionView';
import { repo, type AttemptDraft } from '../data';
import { feedback } from '../services/feedback';
import { useLastResult } from '../state/session';
import { useCalmMotion } from '../state/settings';

/**
 * Learning (§11): one question per screen, instant feedback, a second chance
 * at the end for anything missed. Grading here is for feel; the server
 * re-grades in submitSession and its numbers are the ones we show at the end.
 */
export default function Session() {
  const { mode = 'daily_mission', mistakeId } = useLocalSearchParams<{ mode?: GameMode; mistakeId?: string }>();
  const [queue, setQueue] = useState<Question[] | null>(null);
  const [i, setI] = useState(0);
  const [draft, setDraft] = useState<AnswerPayload | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [wasCorrect, setWasCorrect] = useState(false);
  const [combo, setCombo] = useState(0);
  const [mood, setMood] = useState<MullieMood>('idle');
  const [reaction, setReaction] = useState(0);
  const [lastXp, setLastXp] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const attempts = useRef<AttemptDraft[]>([]);
  const seenIds = useRef(new Set<string>());
  const requeued = useRef(new Set<string>());
  const shownAt = useRef(Date.now());
  const startedAt = useRef(new Date().toISOString());
  const setResult = useLastResult((s) => s.set);

  // Load, and — for a freshly captured mistake — keep pulling in variants as validation finishes (§4).
  useEffect(() => {
    let alive = true;
    const load = () =>
      (mistakeId ? repo.questionsForMistake(mistakeId) : repo.questionsForMode(mode, new Date())).then((qs) => {
        if (!alive) return;
        const ordered = mistakeId ? [...qs].sort((a, b) => Number(b.kind === 'retry_original') - Number(a.kind === 'retry_original')) : qs;
        setQueue((cur) => {
          if (!cur) return ordered;
          const have = new Set(cur.map((q) => q.id));
          return [...cur, ...ordered.filter((q) => !have.has(q.id))];
        });
      });
    load();
    const t = mistakeId ? setInterval(load, 2000) : undefined;
    const stop = mistakeId ? setTimeout(() => t && clearInterval(t), 60_000) : undefined;
    return () => {
      alive = false;
      if (t) clearInterval(t);
      if (stop) clearTimeout(stop);
    };
  }, [mode, mistakeId]);

  useEffect(() => {
    shownAt.current = Date.now();
  }, [i]);

  if (!queue) return <View style={{ flex: 1, backgroundColor: color.bg }} />;
  const q = queue[i];

  function check(answer: AnswerPayload | null = draft) {
    if (!q || !answer) return;
    const ok = grade(q, answer);
    const firstExposure = !seenIds.current.has(q.id);
    seenIds.current.add(q.id);
    attempts.current.push({ questionId: q.id, answer, responseMs: Date.now() - shownAt.current });

    const nextCombo = ok ? combo + 1 : 0;
    setCombo(nextCombo);
    setWasCorrect(ok);
    setRevealed(true);
    setLastXp(xpForAnswer({ correct: ok, combo: nextCombo, firstExposure }));
    setMood(ok ? (nextCombo >= 3 ? 'celebrate' : 'happy') : 'encourage');
    setReaction((r) => r + 1);
    ok ? feedback.correct() : feedback.retry();

    // Missed it? It comes back once at the end — "한 번 더".
    if (!ok && !requeued.current.has(q.id)) {
      requeued.current.add(q.id);
      setQueue((cur) => (cur ? [...cur, q] : cur));
    }
  }

  async function next() {
    setDraft(null);
    setRevealed(false);
    setMood('idle');
    if (i + 1 < queue!.length) {
      setI(i + 1);
      return;
    }
    setSubmitting(true);
    try {
      const result = await repo.submitSession({ mode, startedAt: startedAt.current, attempts: attempts.current });
      setResult(result);
      feedback.celebrate();
      router.replace('/complete');
    } catch {
      setSubmitting(false);
      Alert.alert('저장이 잠깐 막혔어요', '연결되면 다시 시도할게요.', [{ text: '다시 시도', onPress: next }]);
    }
  }

  function quit() {
    if (attempts.current.length === 0) return router.back();
    Alert.alert('여기까지 할까?', '푼 문제는 저장돼요.', [
      { text: '계속하기', style: 'cancel' },
      {
        text: '그만하기',
        onPress: async () => {
          const result = await repo.submitSession({ mode, startedAt: startedAt.current, attempts: attempts.current });
          setResult(result);
          router.replace('/complete');
        },
      },
    ]);
  }

  function report() {
    if (!q) return;
    Alert.alert('이 문제가 이상해요', '어떤 문제가 있나요?', [
      { text: '정답이 틀렸어요', onPress: () => doReport('wrong_answer') },
      { text: '문제가 애매해요', onPress: () => doReport('ambiguous') },
      { text: '내 오답과 상관없어요', onPress: () => doReport('off_topic') },
      { text: '취소', style: 'cancel' },
    ]);
  }
  async function doReport(reason: string) {
    await repo.reportQuestion(q!.id, reason);
    // Pull it out of this session right away; the server suspends it everywhere.
    setQueue((cur) => (cur ? cur.filter((x, k) => k <= i || x.id !== q!.id) : cur));
    next();
  }

  if (!q) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.lg }}>
          <Mullie mood="thinking" size={140} />
          <Txt variant="heading" style={{ textAlign: 'center' }}>
            아직 풀 문제가 없어요.{'\n'}오답을 찍으면 바로 만들어줄게요!
          </Txt>
          <PlayButton tone="retry" label="오답 찍기" onPress={() => router.replace('/(tabs)/capture')} />
        </View>
      </SafeAreaView>
    );
  }

  const selfGraded = q.kind === 'retry_original' && !q.choices;

  return (
    <SafeAreaView style={styles.root}>
      {repo.mode === 'demo' && <DemoBanner />}
      <View style={styles.column}>
        <View style={styles.top}>
          <Pressable onPress={quit} hitSlop={12} accessibilityLabel="그만하기" accessibilityRole="button" style={styles.close}>
            <IconClose size={20} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <ProgressBar value={(i + (revealed ? 1 : 0)) / queue.length} />
          </View>
          <Combo n={combo} />
        </View>

        <Animated.ScrollView
          key={`${q.id}-${i}`}
          entering={SlideInRight.springify().damping(18)}
          exiting={SlideOutLeft.duration(140)}
          contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 220 }}
        >
          <View style={styles.tag}>
            <Txt variant="label" style={{ color: palette.coralDeep }}>
              {sourceTag(mode, q, requeued.current.has(q.id) && seenIds.current.has(q.id) && !revealed)}
            </Txt>
          </View>
          <View style={styles.ask}>
            <View style={{ marginTop: 6 }}>
              <Mullie size={76} mood={mood} reaction={reaction} />
            </View>
            <View style={styles.bubble}>
              <View style={styles.bubbleTail} />
              <Txt variant="heading" accessibilityRole="header" style={{ fontSize: 19, lineHeight: 27 }}>
                {questionTitle(q)}
              </Txt>
            </View>
          </View>
          <QuestionView
            hideTitle
            q={q}
            draft={draft}
            revealed={revealed}
            setDraft={(a) => {
              setDraft(a);
              if (selfGraded && a?.kind === 'self_grade') check(a);
            }}
          />
        </Animated.ScrollView>

        {!revealed && !selfGraded && (
          <View style={styles.footer}>
            <PlayButton size="lg" label="확인" disabled={!draft} onPress={() => check()} />
          </View>
        )}

        {revealed && (
          <FeedbackSheet
            correct={wasCorrect}
            xp={lastXp}
            explanation={q.explanation}
            onNext={next}
            onReport={report}
            busy={submitting}
            last={i + 1 >= queue.length}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

function sourceTag(mode: GameMode, q: Question, again: boolean): string {
  if (again) return '한 번 더 · 아까 놓친 문제';
  if (q.kind === 'retry_original') return '다시 도전 · 내가 틀렸던 그 문제';
  if (q.origin === 'demo') return mode === 'revenge' ? '다시 도전 · 데모 오답' : '오늘의 문제 · 데모 오답에서';
  return mode === 'revenge' ? '다시 도전 · 내 오답' : '오늘의 문제 · 내 오답에서';
}

function Combo({ n }: { n: number }) {
  const calm = useCalmMotion();
  const s = useSharedValue(1);
  useEffect(() => {
    if (n >= 2 && !calm) s.value = withSequence(withTiming(1.35, { duration: 90 }), withSpring(1, motion.pop));
  }, [n, calm, s]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  if (n < 2) return <View style={{ width: 44 }} />;
  return (
    <Animated.View style={[styles.combo, st]} accessibilityLabel={`${n} 연속 정답`}>
      <Txt variant="label">x{n}</Txt>
    </Animated.View>
  );
}

function FeedbackSheet({
  correct,
  xp,
  explanation,
  onNext,
  onReport,
  busy,
  last,
}: {
  correct: boolean;
  xp: number;
  explanation: string;
  onNext: () => void;
  onReport: () => void;
  busy: boolean;
  last: boolean;
}) {
  const calm = useCalmMotion();
  return (
    <Animated.View
      entering={calm ? FadeIn.duration(120) : SlideInDown.springify().damping(17).stiffness(220)}
      style={[styles.sheet, { backgroundColor: correct ? palette.limeTint : palette.coralTint, borderColor: correct ? palette.lime : palette.coral }]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={[styles.badge, { backgroundColor: correct ? palette.lime : palette.coral }]}>
          {correct ? (
            <IconCheck color={palette.ink} />
          ) : (
            <IconRetry />
          )}
        </View>
        <Txt variant="title" style={{ flex: 1, color: correct ? '#5F7D17' : palette.coralDeep }}>
          {correct ? '좋아, 맞았어!' : '아깝다, 다시 도전!'}
        </Txt>
        <Animated.View entering={calm ? undefined : FadeInUp.delay(80).springify()}>
          <Txt variant="heading" style={{ color: correct ? palette.limeDeep : palette.coralDeep }}>
            +{xp} XP
          </Txt>
        </Animated.View>
      </View>
      <Txt>{explanation}</Txt>
      {!correct && (
        <Txt variant="caption" tone="muted">
          이 문제는 마지막에 다시 나와요.
        </Txt>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Pressable onPress={onReport} hitSlop={10} accessibilityRole="button" accessibilityLabel="문제 신고" style={styles.flag}>
          <IconFlag />
        </Pressable>
        <PlayButton style={{ flex: 1 }} size="lg" tone={correct ? 'primary' : 'retry'} label={last ? '끝내기' : '계속'} disabled={busy} onPress={onNext} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  column: { flex: 1, width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingTop: space.sm },
  close: { width: 40, height: 40, borderRadius: 12, backgroundColor: palette.paper, borderWidth: 2, borderColor: palette.sand, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center' },
  tag: { alignSelf: 'flex-start', backgroundColor: palette.coralTint, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, marginBottom: -space.xs },
  ask: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  bubble: { flex: 1, backgroundColor: palette.paper, borderRadius: 20, borderWidth: 2, borderColor: palette.sand, borderBottomWidth: 5, paddingHorizontal: space.md, paddingVertical: space.sm + 2 },
  bubbleTail: { position: 'absolute', left: -9, top: 26, width: 16, height: 16, backgroundColor: palette.paper, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: palette.sand, transform: [{ rotate: '45deg' }] },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.lg },
  combo: {
    minWidth: 44,
    height: 32,
    paddingHorizontal: space.xs,
    borderRadius: radius.pill,
    borderWidth: stroke.width,
    borderColor: stroke.color,
    backgroundColor: palette.sun,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: space.lg,
    paddingBottom: space.xl,
    gap: space.sm,
    borderTopWidth: 3,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  flag: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    borderWidth: stroke.width,
    borderColor: stroke.color,
    backgroundColor: palette.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
