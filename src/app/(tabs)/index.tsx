import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Hud } from '../../components/Hud';
import { IconPearl } from '../../components/Icons';
import { Mullie, type MullieMood } from '../../components/Mullie';
import { PlayButton } from '../../components/PlayButton';
import { DemoBanner } from '../../components/Screen';
import { Txt } from '../../components/Txt';
import { palette, space } from '../../design/tokens';
import { estimateMinutes } from '../../domain/session';
import { repo, type HomeSnapshot } from '../../data';
import { Bubble, Cloud, Drop, Glint, Heart, Ripple, Sun, WaveBand } from '../../features/sea/SeaParts';
import { feedback } from '../../services/feedback';
import { useCalmMotion } from '../../state/settings';

/**
 * Home (§11): Mullie floating on open sea — something to play with for a few
 * seconds — and one clear next step at the bottom.
 *
 * Play: tap Mullie to make it jump, drag it into the air and let go, press and
 * hold to pet it, tap the water and it swims there. Physics runs on the UI
 * thread (useFrameCallback); gestures only set targets.
 */
const NONE = 99999;
const LINES = ['뿌우! 반가워', '오늘도 조금 더 멀리 가 보자', '틀렸던 문제, 같이 잡으러 가자', '헤헤, 간지러워', '한 번 더! 한 번 더!'];

type Fx =
  | { id: number; kind: 'ripple'; x: number; y: number; big: number }
  | { id: number; kind: 'drop'; x: number; y: number; dx: number; up: number; r: number }
  | { id: number; kind: 'heart'; x: number; y: number; delay: number; drift: number };
type NewFx = Fx extends infer F ? (F extends Fx ? Omit<F, 'id'> : never) : never;

export default function Home() {
  const insets = useSafeAreaInsets();
  const calm = useCalmMotion();
  const [snap, setSnap] = useState<HomeSnapshot | null>(null);
  const [names, setNames] = useState<{ subject: string; concept: string | null }>({ subject: '', concept: null });
  const [size, setSize] = useState({ w: 0, h: 0 });

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        const s = await repo.home(new Date());
        const [subjects, concepts] = await Promise.all([repo.listSubjects(), repo.listConcepts()]);
        if (!alive) return;
        const subj = subjects.find((x) => s.user.subjectIds.includes(x.id)) ?? subjects[0];
        const cid = s.mission[0]?.conceptIds[0];
        setNames({ subject: subj?.name.ko ?? '', concept: concepts.find((c) => c.id === cid)?.name.ko ?? null });
        setSnap(s);
      })();
      return () => {
        alive = false;
      };
    }, []),
  );

  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const { w: W, h: H } = size;
  const surface = Math.round(H * 0.56); // where Mullie floats
  const whaleSize = Math.min(160, Math.max(120, W * 0.38));

  return (
    <View style={styles.root} onLayout={onLayout}>
      {W > 0 && <Sea W={W} H={H} surface={surface} whaleSize={whaleSize} calm={calm} topInset={insets.top} />}

      <View style={[styles.top, { paddingTop: insets.top }]} pointerEvents="box-none">
        {repo.mode === 'demo' && <DemoBanner />}
        {snap && <Hud subject={names.subject} streak={snap.user.progress.streak.current} xp={snap.user.progress.xp} />}
      </View>

      {snap && <TodayCard snap={snap} concept={names.concept} />}
    </View>
  );
}

function TodayCard({ snap, concept }: { snap: HomeSnapshot; concept: string | null }) {
  const { mission, hasMistakes, pendingMistakes, todayDone } = snap;
  const canPlay = mission.length > 0;
  const minutes = estimateMinutes(mission);

  let label: string;
  let title: string;
  let meta: string;
  if (!hasMistakes) {
    label = '시작하기';
    title = '틀린 문제 하나만 보여줄래요?';
    meta = '사진 한 장이면 멀리가 연습 문제를 만들어요';
  } else if (!canPlay) {
    label = pendingMistakes > 0 ? '준비 중' : '오늘은 쉬어도 돼요';
    title = pendingMistakes > 0 ? '문제를 만들고 있어요' : '풀 문제가 다 떨어졌어요';
    meta = pendingMistakes > 0 ? `오답 ${pendingMistakes}개 확인 중 · 다 되면 여기 나와요` : '새 오답을 찍으면 또 만들어 줄게요';
  } else {
    label = todayDone ? '오늘 미션 완료 · 더 풀어도 좋아요' : `오늘 풀 문제 · 내 오답에서 ${mission.length}개`;
    title = concept ? `${concept}, 다시 도전` : '오늘의 다시 도전';
    meta = `약 ${minutes}분 · 다 풀면 진주를 받아요`;
  }

  return (
    <View style={styles.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Txt variant="label" style={{ color: palette.coralDeep }}>
            {label}
          </Txt>
          <Txt variant="title" style={{ fontSize: 22, lineHeight: 28 }} numberOfLines={2}>
            {title}
          </Txt>
          <Txt variant="caption" tone="muted">
            {meta}
          </Txt>
        </View>
        {canPlay && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <IconPearl size={20} />
            <Txt variant="heading" style={{ color: palette.blueDeep, fontSize: 17 }}>
              +{mission.length * 10}
            </Txt>
          </View>
        )}
      </View>
      {canPlay ? (
        <PlayButton
          label={todayDone ? '한 판 더' : '문제 풀기 시작'}
          onPress={() => router.push({ pathname: '/session', params: { mode: 'daily_mission' } })}
        />
      ) : (
        <PlayButton tone={hasMistakes ? 'plain' : 'retry'} label="오답 찍기" onPress={() => router.navigate('/(tabs)/capture')} />
      )}
    </View>
  );
}

function Sea({ W, H, surface, whaleSize, calm, topInset }: { W: number; H: number; surface: number; whaleSize: number; calm: boolean; topInset: number }) {
  const wh = (whaleSize * 130) / 128;
  const baseTop = surface - wh * 0.8; // ~20% of Mullie sits under the waterline

  // physics state (UI thread)
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const vy = useSharedValue(0);
  const air = useSharedValue(0);
  const drag = useSharedValue(0);
  const tx = useSharedValue(NONE);
  const rot = useSharedValue(0);
  const t = useSharedValue(0);
  const calmSV = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    calmSV.value = calm ? 1 : 0;
  }, [calm, calmSV]);

  const [mood, setMood] = useState<MullieMood>('idle');
  const [reaction, setReaction] = useState(0);
  const [blush, setBlush] = useState(false);
  const [look, setLook] = useState(0);
  const [say, setSay] = useState<string | null>('안녕! 나랑 놀자');
  const [touched, setTouched] = useState(false);
  const [fx, setFx] = useState<Fx[]>([]);
  const uid = useRef(0);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const taps = useRef(0);
  const rootRef = useRef<React.ComponentRef<typeof View>>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);

  const later = useCallback((key: string, ms: number, fn: () => void) => {
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(fn, ms);
  }, []);
  useEffect(() => {
    later('say', 4200, () => setSay(null));
    const all = timers.current;
    return () => Object.values(all).forEach(clearTimeout);
  }, [later]);

  const addFx = useCallback((items: NewFx[], life: number) => {
    const made = items.map((f) => ({ ...f, id: ++uid.current }) as Fx);
    setFx((cur) => [...cur, ...made]);
    setTimeout(() => setFx((cur) => cur.filter((f) => !made.includes(f))), life);
  }, []);

  const speak = useCallback((text: string, ms = 2400) => {
    setSay(text);
    later('say', ms, () => setSay(null));
  }, [later]);
  const moodFor = useCallback((m: MullieMood, ms: number) => {
    setMood(m);
    later('mood', ms, () => setMood('idle'));
  }, [later]);

  const onLand = useCallback(
    (atX: number, v: number) => {
      if (v < 3) return;
      const cx = W / 2 + atX;
      const n = Math.min(14, 4 + Math.round(v));
      const drops = Array.from({ length: n }, () => ({
        kind: 'drop' as const,
        x: cx + (Math.random() * 90 - 45),
        y: surface - 2,
        dx: (Math.random() - 0.5) * 70,
        up: 18 + Math.random() * v * 5,
        r: 3 + Math.random() * 3,
      }));
      addFx([...drops, { kind: 'ripple', x: cx, y: surface + 6, big: 1.4 }], 1400);
      feedback.tap();
    },
    [W, surface, addFx],
  );
  const onArrive = useCallback(() => setLook(0), []);

  useFrameCallback((f) => {
    const dt = Math.min(50, f.timeSincePreviousFrame ?? 16);
    const k = dt / 16.7;
    t.value += dt;
    if (drag.value === 1) return;
    if (air.value === 1) {
      vy.value += 0.55 * k;
      y.value += vy.value * k;
      rot.value *= 0.97;
      if (y.value >= 0 && vy.value > 0) {
        const v = vy.value;
        y.value = 0;
        air.value = 0;
        vy.value = -v * 0.2;
        runOnJS(onLand)(x.value, v);
      }
    } else {
      vy.value += -y.value * 0.06 * k;
      vy.value *= Math.pow(0.86, k);
      y.value += vy.value * k;
    }
    if (tx.value !== NONE) {
      const d = tx.value - x.value;
      x.value += d * 0.035 * k;
      rot.value += (Math.max(-10, Math.min(10, d * 0.08)) - rot.value) * 0.1 * k;
      if (Math.abs(d) < 2) {
        tx.value = NONE;
        runOnJS(onArrive)();
      }
    } else {
      rot.value *= Math.pow(0.92, k);
    }
  });

  const bobOf = (tt: number, still: boolean) => {
    'worklet';
    return still ? 0 : Math.sin(tt / 600) * 4;
  };
  const whaleStyle = useAnimatedStyle(() => {
    const still = drag.value === 1 || air.value === 1 || calmSV.value === 1;
    return {
      transform: [{ translateX: x.value }, { translateY: y.value + bobOf(t.value, still) }, { rotate: `${rot.value}deg` }],
    };
  });
  const shadowStyle = useAnimatedStyle(() => {
    const lift = Math.min(1, Math.max(0, -y.value / 170));
    return { opacity: 0.32 * (1 - lift), transform: [{ translateX: x.value }, { scaleX: 1 - lift * 0.5 }] };
  });
  const bubbleStyle = useAnimatedStyle(() => {
    const still = drag.value === 1 || air.value === 1 || calmSV.value === 1;
    const left = Math.max(12, Math.min(W - 12 - 220, W / 2 + x.value - 110));
    return { transform: [{ translateX: left }, { translateY: baseTop - 56 + y.value + bobOf(t.value, still) }] };
  });

  // Gestures on Mullie: tap = jump, drag = lift and drop, hold = pet.
  const g = useRef({ x0: 0, y0: 0, moved: false, pet: false });
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          setTouched(true);
          g.current = { x0: x.value, y0: y.value, moved: false, pet: false };
          later('hold', 480, () => {
            if (g.current.moved) return;
            g.current.pet = true;
            setBlush(true);
            later('blush', 2400, () => setBlush(false));
            moodFor('happy', 1800);
            speak('기분 좋아…', 2000);
            feedback.correct();
            const cx = W / 2 + x.value;
            addFx(
              Array.from({ length: 5 }, (_, i) => ({ kind: 'heart' as const, x: cx + (Math.random() * 80 - 40), y: baseTop + 20 + y.value, delay: i * 160, drift: (Math.random() - 0.5) * 30 })),
              2400,
            );
          });
        },
        onPanResponderMove: (_e, gs) => {
          if (!g.current.moved && Math.hypot(gs.dx, gs.dy) > 7) {
            g.current.moved = true;
            clearTimeout(timers.current.hold);
            drag.value = 1;
            air.value = 0;
            tx.value = NONE;
            moodFor('happy', 100000);
            speak('우와, 날아간다!', 1600);
          }
          if (g.current.moved) {
            x.value = Math.max(-W / 2 + 60, Math.min(W / 2 - 60, g.current.x0 + gs.dx));
            y.value = Math.max(-baseTop + 40, Math.min(24, g.current.y0 + gs.dy));
            rot.value = Math.max(-16, Math.min(16, gs.vx * 14));
            vy.value = 0;
          }
        },
        onPanResponderRelease: () => end(),
        onPanResponderTerminate: () => end(),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [W, baseTop],
  );
  function end() {
    clearTimeout(timers.current.hold);
    if (g.current.moved) {
      drag.value = 0;
      moodFor('happy', 700);
      if (y.value < -2) {
        air.value = 1;
        vy.value = 0;
      }
      return;
    }
    if (g.current.pet) return;
    // tap → jump
    taps.current += 1;
    air.value = 1;
    vy.value = -10.5;
    setReaction((r) => r + 1);
    moodFor('happy', 1300);
    feedback.tap();
    speak(taps.current % 6 === 0 ? '너무 신나! 이제 문제 풀러 갈까?' : LINES[(taps.current - 1) % LINES.length]);
  }

  function tapWater(px: number, py: number) {
    if (!Number.isFinite(px) || !Number.isFinite(py)) return;
    if (py < surface - 40 || py > H * 0.76) return;
    setTouched(true);
    addFx([{ kind: 'ripple', x: px, y: py, big: 1 }], 1400);
    const target = Math.max(-W / 2 + 70, Math.min(W / 2 - 70, px - W / 2));
    tx.value = target;
    setLook(Math.sign(target - x.value));
    moodFor('surprised', 700);
  }

  const farA = surface - Math.round(H * 0.13);
  const farB = surface - Math.round(H * 0.075);
  const deep = surface + Math.round(H * 0.16);

  return (
    <View
      ref={rootRef}
      style={StyleSheet.absoluteFill}
      onLayout={() => rootRef.current?.measureInWindow((ox: number, oy: number) => (origin.current = { x: ox, y: oy }))}
    >
      <Sun x={W * 0.77} y={topInset + 120} />
      <Cloud width={W} top={topInset + 110} duration={38000} offset={0.15} calm={calm} />
      <Cloud width={W} top={topInset + 196} scale={0.72} duration={52000} offset={0.7} calm={calm} />
      <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path
          d={`M${W * 0.14} ${topInset + 180} q5 -5 10 0 q5 -5 10 0 M${W * 0.21} ${topInset + 194} q4 -4 8 0 q4 -4 8 0`}
          stroke={palette.ink}
          strokeWidth={2}
          fill="none"
          strokeLinecap="round"
          opacity={0.4}
        />
      </Svg>

      <WaveBand width={W} top={farA} height={H} amp={6} period={130} color={palette.seaFar} duration={16000} calm={calm} />
      <WaveBand width={W} top={farB} height={H} amp={7} period={78} color={palette.seaMid} duration={11000} reverse calm={calm} />

      {/* tap the water */}
      <Pressable
        accessibilityLabel="바다를 누르면 멀리가 헤엄쳐 가요"
        style={StyleSheet.absoluteFill}
        onPress={(e) => {
          const ne = e.nativeEvent;
          // react-native-web doesn't always fill locationX/Y; fall back to window coordinates.
          if (Number.isFinite(ne.locationX) && Number.isFinite(ne.locationY) && !(ne.locationX === 0 && ne.locationY === 0)) tapWater(ne.locationX, ne.locationY);
          else origin.current && tapWater(ne.pageX - origin.current.x, ne.pageY - origin.current.y);
        }}
      />

      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: W / 2 - 70, top: surface - 6, width: 140, height: 18, borderRadius: 70, backgroundColor: '#3E7FAE' }, shadowStyle]} />

      <Animated.View
        {...responder.panHandlers}
        accessible
        accessibilityRole="button"
        accessibilityLabel="멀리와 놀기"
        accessibilityHint="누르면 점프, 끌면 들어 올리기, 꾹 누르면 쓰다듬기"
        onAccessibilityTap={end}
        style={[{ position: 'absolute', left: W / 2 - whaleSize / 2, top: baseTop, width: whaleSize, height: wh, transformOrigin: '50% 85%' }, whaleStyle]}
      >
        <Mullie size={whaleSize} mood={mood} reaction={reaction} blush={blush} look={look} bob={false} />
      </Animated.View>

      <WaveBand width={W} top={surface} height={H} amp={7} period={97} color={palette.sea} duration={7000} calm={calm} />
      <WaveBand width={W} top={deep} height={H} amp={6} period={130} color={palette.seaDeep} duration={12000} reverse calm={calm} />
      {[
        [0.15, 0.08, 10, 0],
        [0.22, 0.15, 6, 1200],
        [0.82, 0.06, 8, 2100],
        [0.77, 0.13, 12, 600],
        [0.54, 0.1, 6, 3000],
      ].map(([bx, by, r, d], i) => (
        <Bubble key={i} x={W * bx} y={deep + H * by} r={r} delay={d} calm={calm} />
      ))}
      {[
        [0.1, 0.03, 22, 0],
        [0.77, 0.045, 18, 1400],
        [0.64, 0.12, 26, 700],
        [0.18, 0.17, 16, 2200],
      ].map(([gx, gy, gw, d], i) => (
        <Glint key={i} x={W * gx} y={surface + H * gy} w={gw} delay={d} calm={calm} />
      ))}

      {fx.map((f) =>
        f.kind === 'ripple' ? (
          <Ripple key={f.id} x={f.x} y={f.y} big={f.big} />
        ) : f.kind === 'drop' ? (
          <Drop key={f.id} x={f.x} y={f.y} dx={f.dx} up={f.up} r={f.r} />
        ) : (
          <Heart key={f.id} x={f.x} y={f.y} delay={f.delay} drift={f.drift} />
        ),
      )}

      {say && (
        <Animated.View pointerEvents="none" style={[styles.sayWrap, bubbleStyle]}>
          <View style={styles.say}>
            <Txt variant="heading" style={{ fontSize: 16, lineHeight: 22 }}>
              {say}
            </Txt>
          </View>
        </Animated.View>
      )}

      {!touched && (
        <View pointerEvents="none" style={[styles.hint, { top: surface + 40 }]}>
          <Txt variant="label" style={{ color: '#2F5F86' }}>
            멀리를 눌러 보세요 · 끌어도 돼요
          </Txt>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.sky, overflow: 'hidden' },
  top: { position: 'absolute', left: 0, right: 0, top: 0 },
  card: {
    position: 'absolute',
    left: space.md,
    right: space.md,
    bottom: space.md + 6,
    backgroundColor: palette.paper,
    borderRadius: 24,
    padding: space.md,
    gap: 14,
    shadowColor: palette.seaLip,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 0,
    borderBottomWidth: 0,
  },
  sayWrap: { position: 'absolute', left: 0, top: 0, width: 220, alignItems: 'center' },
  say: {
    backgroundColor: palette.paper,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  hint: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
});
