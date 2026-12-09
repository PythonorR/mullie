import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { IconGear, IconPearl, IconStreak } from '../../components/Icons';
import { Mullie } from '../../components/Mullie';
import { ProgressBar } from '../../components/ProgressBar';
import { Screen } from '../../components/Screen';
import { Txt } from '../../components/Txt';
import { palette, space } from '../../design/tokens';
import { levelFromXp } from '../../domain/gamification';
import type { Concept, Mastery, Mistake, User } from '../../domain/types';
import { repo } from '../../data';
import { pearlBalance, useWardrobe } from '../../state/wardrobe';

/**
 * 내 기록: level, streak, how each concept is growing, and every mistake you've
 * brought in. Settings sit behind the gear in the corner.
 */
const STATE_KO: Record<Mastery['state'], string> = {
  new: '시작',
  learning: '익히는 중',
  shaky: '흔들흔들',
  solid: '튼튼',
  mastered: '정복',
};

export default function Records() {
  const spent = useWardrobe((s) => s.spent);
  const [data, setData] = useState<{ user: User | null; concepts: Concept[]; mastery: Mastery[]; mistakes: Mistake[] } | null>(null);
  useFocusEffect(
    useCallback(() => {
      Promise.all([repo.getUser(), repo.listConcepts(), repo.listMastery(), repo.listMistakes()]).then(([user, concepts, mastery, mistakes]) =>
        setData({ user, concepts, mastery, mistakes }),
      );
    }, []),
  );
  if (!data) return <Screen>{null}</Screen>;

  const { user, mistakes } = data;
  const name = (id: string) => data.concepts.find((c) => c.id === id)?.name.ko ?? id.split('.').pop();
  const xp = user?.progress.xp ?? 0;
  const lv = levelFromXp(xp);
  const overcome = mistakes.filter((m) => m.overcome).length;

  return (
    <Screen>
      <View style={styles.head}>
        <Txt variant="title">내 기록</Txt>
        <Pressable accessibilityRole="button" accessibilityLabel="설정" onPress={() => router.push('/profile')} style={styles.gear} hitSlop={8}>
          <IconGear />
        </Pressable>
      </View>

      <View style={[styles.card, styles.levelCard]}>
        <Mullie size={84} mood="happy" />
        <View style={{ flex: 1, gap: 6 }}>
          <Txt variant="label" style={{ color: palette.limeDeep }}>
            {user?.displayName ? `${user.displayName}의 멀리` : '나의 멀리'}
          </Txt>
          <Txt variant="title" style={{ fontSize: 24 }}>
            Lv.{lv.level}
          </Txt>
          <ProgressBar value={lv.needed ? lv.into / lv.needed : 0} height={12} />
          <Txt variant="caption" tone="muted">
            다음 레벨까지 {Math.max(0, lv.needed - lv.into)} XP
          </Txt>
        </View>
      </View>

      <View style={styles.tiles}>
        <Tile head={palette.coralTint} label="연속 학습">
          <IconStreak lit={(user?.progress.streak.current ?? 0) > 0} />
          <Txt variant="heading" style={{ color: palette.coralDeep }}>
            {user?.progress.streak.current ?? 0}일
          </Txt>
          <Txt variant="caption" tone="muted">
            최장 {user?.progress.streak.longest ?? 0}일
          </Txt>
        </Tile>
        <Tile head={palette.limeTint} label="극복한 오답">
          <Txt variant="heading" style={{ color: palette.limeDeep }}>
            {overcome}
            <Txt variant="caption" tone="muted">
              {' '}/ {mistakes.length}
            </Txt>
          </Txt>
          <Txt variant="caption" tone="muted">
            다시 도전 성공
          </Txt>
        </Tile>
        <Tile head={palette.blueTint} label="진주">
          <IconPearl />
          <Txt variant="heading" style={{ color: palette.blueDeep }}>
            {pearlBalance(xp, spent).toLocaleString('ko-KR')}
          </Txt>
          <Txt variant="caption" tone="muted">
            총 {xp.toLocaleString('ko-KR')} XP
          </Txt>
        </Tile>
      </View>

      <View style={{ gap: space.sm }}>
        <Txt variant="heading">개념별 성장</Txt>
        {data.mastery.length === 0 ? (
          <Txt tone="muted">문제를 풀면 개념마다 자라기 시작해요.</Txt>
        ) : (
          <View style={styles.card}>
            {data.mastery.map((m, i) => (
              <View
                key={m.conceptId}
                style={[styles.conceptRow, i > 0 && styles.divider]}
                accessible
                accessibilityLabel={`${name(m.conceptId)} ${STATE_KO[m.state]} ${Math.round(m.score)}퍼센트`}
              >
                <Ring score={m.score} />
                <View style={{ flex: 1 }}>
                  <Txt variant="bodyStrong">{name(m.conceptId)}</Txt>
                  <Txt variant="caption" tone="muted">
                    {STATE_KO[m.state]} · 푼 문제 {m.attempts}개
                  </Txt>
                </View>
                <Txt variant="heading" style={{ fontSize: 17, color: m.score >= 70 ? palette.limeDeep : palette.blueDeep }}>
                  {Math.round(m.score)}%
                </Txt>
              </View>
            ))}
          </View>
        )}
        <Txt variant="caption" tone="faint">
          성장 정도는 지금까지의 풀이 기록으로 짐작한 값이에요. 실제 시험 점수를 보장하지는 않아요.
        </Txt>
      </View>

      <View style={{ gap: space.sm }}>
        <Txt variant="heading">내 오답 모음</Txt>
        {mistakes.length === 0 ? (
          <Txt tone="muted">아직 찍은 오답이 없어요.</Txt>
        ) : (
          <View style={styles.card}>
            {mistakes.map((m, i) => (
              <Pressable
                key={m.id}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/mistake/[id]', params: { id: m.id } })}
                style={[styles.mistakeRow, i > 0 && styles.divider]}
              >
                <View style={[styles.badge, { backgroundColor: m.overcome ? palette.limeTint : m.status === 'ready' ? palette.coralTint : palette.creamDeep }]}>
                  <Txt variant="label" style={{ color: m.overcome ? palette.limeDeep : m.status === 'ready' ? palette.coralDeep : palette.muted }}>
                    {m.overcome ? '극복' : m.status === 'ready' ? '도전 중' : '준비 중'}
                  </Txt>
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="bodyStrong" numberOfLines={2}>
                    {m.extracted?.problemText.value ?? '분석 중…'}
                  </Txt>
                  <Txt variant="caption" tone="muted">
                    {m.conceptIds.map(name).join(' · ') || '개념 찾는 중'}
                  </Txt>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
}

function Tile({ head, label, children }: { head: string; label: string; children: React.ReactNode }) {
  return (
    <View style={styles.tile}>
      <View style={[styles.tileHead, { backgroundColor: head }]}>
        <Txt variant="label">{label}</Txt>
      </View>
      <View style={styles.tileBody}>{children}</View>
    </View>
  );
}

function Ring({ score }: { score: number }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <Svg width={40} height={40} viewBox="0 0 40 40">
      <Circle cx={20} cy={20} r={r} stroke={palette.creamDeep} strokeWidth={6} fill="none" />
      <Circle
        cx={20}
        cy={20}
        r={r}
        stroke={score >= 70 ? palette.lime : palette.blue}
        strokeWidth={6}
        fill="none"
        strokeDasharray={`${(c * score) / 100} ${c}`}
        strokeLinecap="round"
        rotation={-90}
        origin="20,20"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gear: { width: 44, height: 44, borderRadius: 14, backgroundColor: palette.paper, borderWidth: 2, borderColor: palette.sand, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: palette.paper, borderRadius: 20, borderWidth: 2, borderColor: palette.sand, borderBottomWidth: 5, paddingHorizontal: space.md },
  levelCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  tiles: { flexDirection: 'row', gap: space.sm },
  tile: { flex: 1, borderRadius: 18, backgroundColor: palette.paper, borderWidth: 2, borderColor: palette.sand, borderBottomWidth: 5, overflow: 'hidden' },
  tileHead: { paddingVertical: 6, alignItems: 'center' },
  tileBody: { alignItems: 'center', gap: 2, paddingVertical: space.sm },
  conceptRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  mistakeRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  divider: { borderTopWidth: 1.5, borderTopColor: palette.creamDeep },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, minWidth: 56, alignItems: 'center' },
});
