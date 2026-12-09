import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconPearl, IconStreak } from '../components/Icons';
import { Mullie } from '../components/Mullie';
import { PlayButton } from '../components/PlayButton';
import { DemoBanner } from '../components/Screen';
import { Txt } from '../components/Txt';
import { palette, space } from '../design/tokens';
import { repo } from '../data';
import { WaveBand } from '../features/sea/SeaParts';
import { useLastResult } from '../state/session';
import { useCalmMotion } from '../state/settings';

/** Session Complete (§11): Mullie jumps for joy, then what you earned and an easy way out or back in. */
export default function Complete() {
  const r = useLastResult((s) => s.result);
  const calm = useCalmMotion();
  const insets = useSafeAreaInsets();
  const { width: W } = useWindowDimensions();
  const [shownXp, setShownXp] = useState(calm ? (r?.xpEarned ?? 0) : 0);

  // Count-up pearls — short (<0.7s) so it never stalls the user.
  useEffect(() => {
    if (!r || calm) return;
    const start = Date.now();
    const t = setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / 650);
      setShownXp(Math.round(r.xpEarned * (1 - Math.pow(1 - p, 3))));
      if (p === 1) clearInterval(t);
    }, 16);
    return () => clearInterval(t);
  }, [r, calm]);

  useEffect(() => {
    if (!r) router.replace('/(tabs)');
  }, [r]);
  if (!r) return null;
  const acc = r.total ? Math.round((r.correctCount / r.total) * 100) : 0;
  const heroH = 300 + insets.top;

  return (
    <View style={styles.root}>
      <View style={[styles.hero, { height: heroH }]}>
        {repo.mode === 'demo' && (
          <View style={{ paddingTop: insets.top }}>
            <DemoBanner />
          </View>
        )}
        <WaveBand width={W} top={heroH - 70} height={heroH} amp={6} period={110} color={palette.seaMid} duration={11000} reverse calm={calm} />
        <JumpingWhale calm={calm} bottom={44} />
        <WaveBand width={W} top={heroH - 52} height={heroH} amp={7} period={90} color={palette.sea} duration={7000} calm={calm} />
        {!calm && <Confetti W={W} H={heroH} />}
        <View style={[styles.heroText, { top: insets.top + (repo.mode === 'demo' ? 34 : 14) }]}>
          <Txt variant="display" style={{ color: palette.navy }}>
            {r.leveledUp ? `Lv.${r.level}!` : '다 풀었다!'}
          </Txt>
          <Txt variant="bodyStrong" style={{ color: '#3F6E95' }}>
            {r.leveledUp ? '멀리가 한 뼘 자랐어요' : `${r.total}문제 중 ${r.correctCount}개 맞혔어요`}
          </Txt>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.tiles}>
          <Tile delay={0} head={palette.blueDeep} label="받은 진주">
            <View style={styles.row}>
              <IconPearl size={22} />
              <Txt variant="title" style={{ color: palette.blueDeep }}>
                +{shownXp}
              </Txt>
            </View>
          </Tile>
          <Tile delay={90} head={palette.limeDeep} label="정답률">
            <Txt variant="title" style={{ color: '#5F7D17' }}>
              {acc}%
            </Txt>
          </Tile>
          <Tile delay={180} head={palette.sunDeep} label="최고 콤보">
            <Txt variant="title" style={{ color: '#A8781A' }}>
              x{r.bestCombo}
            </Txt>
          </Tile>
        </View>

        <Animated.View entering={FadeInDown.delay(260).springify()} style={styles.streak}>
          <IconStreak size={28} lit={r.streak.current > 0} />
          <View style={{ flex: 1 }}>
            <Txt variant="heading" style={{ color: palette.coralDeep }}>
              {r.streak.current}일 연속!
            </Txt>
            <Txt variant="caption" tone="muted">
              내일도 오면 {r.streak.current + 1}일째예요
            </Txt>
          </View>
        </Animated.View>

        {r.overcomeConceptIds.length > 0 && (
          <Animated.View entering={FadeInDown.delay(400).springify()} style={styles.overcome}>
            <Txt variant="label" style={{ color: '#5F7D17' }}>
              다시 도전 성공
            </Txt>
            <Txt variant="heading">
              틀렸던 개념 {r.overcomeConceptIds.length}개 극복 · 보너스 +{r.overcomeConceptIds.length * 30}
            </Txt>
          </Animated.View>
        )}

        <View style={{ flex: 1 }} />
        <View style={{ gap: space.sm, paddingBottom: Math.max(insets.bottom, space.lg) }}>
          <PlayButton size="lg" label="좋아, 끝!" onPress={() => router.replace('/(tabs)')} />
          <PlayButton size="sm" tone="plain" label="한 판 더" onPress={() => router.replace({ pathname: '/session', params: { mode: 'daily_mission' } })} />
        </View>
      </View>
    </View>
  );
}

function JumpingWhale({ calm, bottom }: { calm: boolean; bottom: number }) {
  const y = useSharedValue(0);
  const rot = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    const up = { duration: 380, easing: Easing.out(Easing.quad) };
    const down = { duration: 380, easing: Easing.in(Easing.quad) };
    y.value = withRepeat(withSequence(withTiming(-70, up), withTiming(0, down), withTiming(0, { duration: 900 })), -1);
    rot.value = withRepeat(withSequence(withTiming(-10, up), withTiming(6, down), withTiming(0, { duration: 900 })), -1);
  }, [calm, y, rot]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { rotate: `${rot.value}deg` }] }));
  return (
    <Animated.View style={[{ position: 'absolute', bottom, alignSelf: 'center' }, st]}>
      <Mullie size={150} mood="celebrate" reaction={1} bob={false} />
    </Animated.View>
  );
}

const CONFETTI = [palette.coral, palette.lime, palette.sun, palette.blue, palette.paper];

function Confetti({ W, H }: { W: number; H: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        x: Math.random() * W,
        delay: Math.random() * 1400,
        dur: 1800 + Math.random() * 1400,
        color: CONFETTI[i % CONFETTI.length],
        w: 6 + Math.random() * 5,
        round: i % 3 === 0,
        spin: (Math.random() - 0.5) * 720,
      })),
    [W],
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {bits.map((b, i) => (
        <Bit key={i} {...b} H={H} />
      ))}
    </View>
  );
}

function Bit({ x, delay, dur, color, w, round, spin, H }: { x: number; delay: number; dur: number; color: string; w: number; round: boolean; spin: number; H: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: dur, easing: Easing.linear }), 2, false));
  }, [p, delay, dur]);
  const st = useAnimatedStyle(() => ({
    opacity: p.value === 0 ? 0 : 1 - p.value * 0.3,
    transform: [{ translateY: -20 + p.value * (H * 0.75) }, { translateX: Math.sin(p.value * 6) * 12 }, { rotate: `${p.value * spin}deg` }],
  }));
  return (
    <Animated.View
      style={[
        { position: 'absolute', left: x, top: 0, width: w, height: round ? w : w * 1.6, borderRadius: round ? w : 2, backgroundColor: color, borderWidth: 1.5, borderColor: palette.ink },
        st,
      ]}
    />
  );
}

function Tile({ head, label, delay, children }: { head: string; label: string; delay: number; children: React.ReactNode }) {
  return (
    <Animated.View entering={ZoomIn.delay(delay).springify().damping(12)} style={[styles.tile, { borderColor: head }]}>
      <View style={[styles.tileHead, { backgroundColor: head }]}>
        <Txt variant="label" style={{ color: palette.paper }}>
          {label}
        </Txt>
      </View>
      <View style={styles.tileBody}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.cream },
  hero: { backgroundColor: palette.sky, overflow: 'hidden' },
  heroText: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 2 },
  body: { flex: 1, paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.md, width: '100%', maxWidth: 520, alignSelf: 'center' },
  tiles: { flexDirection: 'row', gap: space.sm },
  tile: { flex: 1, borderRadius: 18, borderWidth: 2, borderBottomWidth: 5, backgroundColor: palette.paper, overflow: 'hidden' },
  tileHead: { alignItems: 'center', paddingVertical: 5 },
  tileBody: { alignItems: 'center', justifyContent: 'center', paddingVertical: space.sm, minHeight: 56 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: 18, backgroundColor: palette.coralTint },
  overcome: { padding: space.md, borderRadius: 18, backgroundColor: palette.limeTint, gap: 2 },
});
