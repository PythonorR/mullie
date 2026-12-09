import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View, StyleSheet } from 'react-native';
import Animated, { FadeInRight, FadeOutLeft } from 'react-native-reanimated';
import { Mullie } from '../components/Mullie';
import { PlayButton } from '../components/PlayButton';
import { ProgressBar } from '../components/ProgressBar';
import { Screen } from '../components/Screen';
import { Txt } from '../components/Txt';
import { ChoiceTile } from '../features/questions/ChoiceTile';
import { palette, radius, space, stroke } from '../design/tokens';
import type { LearnerType } from '../domain/types';
import { repo } from '../data';
import { useAsync } from '../state/useAsync';

/**
 * Onboarding survey (§2): who you are → what you're preparing for → which subjects.
 * It ends on the camera, because the first mistake *is* the first lesson.
 */
const LEARNERS: { id: LearnerType; label: string }[] = [
  { id: 'high_school', label: '고등학생' },
  { id: 'university', label: '대학생' },
  { id: 'exam_prep', label: '시험 준비 중' },
  { id: 'other', label: '그 밖에' },
];

const TARGET_SUGGESTIONS: Record<LearnerType, string[]> = {
  high_school: ['수능', '내신', '모의고사'],
  university: ['전공 시험', '확률과 통계', '미적분학'],
  exam_prep: ['공무원', '자격증', 'TOEIC', '편입'],
  other: ['혼자 공부', '재교육'],
};

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [learner, setLearner] = useState<LearnerType | null>(null);
  const [targets, setTargets] = useState<string[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const { data: catalog } = useAsync(() => repo.listSubjects());

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const unsupportedPicked = (catalog ?? []).filter((s) => subjects.includes(s.id) && s.support !== 'supported');

  const canNext = [name.trim().length > 0 && learner !== null, targets.length > 0, subjects.length > 0][step];

  async function finish() {
    setSaving(true);
    try {
      await repo.completeOnboarding({ displayName: name.trim(), learnerType: learner!, targets, subjectIds: subjects });
      router.replace({ pathname: '/(tabs)/capture', params: { first: '1' } });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      footer={
        <PlayButton
          size="lg"
          label={step < 2 ? '다음' : '첫 오답 찍으러 가기'}
          disabled={!canNext || saving}
          onPress={() => (step < 2 ? setStep(step + 1) : finish())}
        />
      }
    >
      <ProgressBar value={(step + 1) / 3} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.md }}>
        <Mullie size={88} mood={step === 2 ? 'happy' : 'wave'} reaction={step + 1} />
        <View style={styles.bubble}>
          <Txt variant="bodyStrong">
            {['안녕! 나는 멀리야. 너는?', '무엇을 준비하고 있어?', '어떤 과목에서 자주 틀려?'][step]}
          </Txt>
        </View>
      </View>

      <Animated.View key={step} entering={FadeInRight.springify()} exiting={FadeOutLeft.duration(120)} style={{ gap: space.md }}>
        {step === 0 && (
          <>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="이름 또는 닉네임"
              placeholderTextColor={palette.inkFaint}
              style={styles.input}
              maxLength={20}
              returnKeyType="done"
            />
            <Txt variant="label" tone="muted">
              나는…
            </Txt>
            {LEARNERS.map((l) => (
              <ChoiceTile key={l.id} label={l.label} state={learner === l.id ? 'selected' : 'idle'} onPress={() => setLearner(l.id)} />
            ))}
          </>
        )}

        {step === 1 && learner && (
          <View style={styles.chips}>
            {TARGET_SUGGESTIONS[learner].map((t) => (
              <View key={t} style={{ minWidth: '45%', flexGrow: 1 }}>
                <ChoiceTile label={t} state={targets.includes(t) ? 'selected' : 'idle'} onPress={() => setTargets(toggle(targets, t))} />
              </View>
            ))}
          </View>
        )}

        {step === 2 && (
          <>
            {(catalog ?? []).map((s) => (
              <ChoiceTile
                key={s.id}
                label={s.support === 'supported' ? s.name.ko : `${s.name.ko}  ·  곧 지원`}
                state={subjects.includes(s.id) ? 'selected' : 'idle'}
                onPress={() => setSubjects(toggle(subjects, s.id))}
              />
            ))}
            {unsupportedPicked.length > 0 && (
              <Txt variant="caption" tone="muted">
                {unsupportedPicked.map((s) => s.name.ko).join(', ')} 과목은 아직 문제를 만들 수 없어요. 오답은 미리 모아둘 수 있고, 지원이
                시작되면 알려줄게요.
              </Txt>
            )}
          </>
        )}
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bubble: {
    flex: 1,
    backgroundColor: palette.paper,
    borderWidth: stroke.width,
    borderColor: stroke.color,
    borderRadius: radius.lg,
    borderBottomLeftRadius: 4,
    padding: space.md,
    marginBottom: space.lg,
  },
  input: {
    height: 56,
    borderWidth: stroke.width,
    borderColor: stroke.color,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    backgroundColor: palette.paper,
    fontSize: 18,
    fontWeight: '700',
    color: palette.ink,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
