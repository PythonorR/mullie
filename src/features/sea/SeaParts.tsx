import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { palette } from '../../design/tokens';

/**
 * The sea's moving parts. Each loops on the UI thread and stops when `calm`
 * (reduce motion) is on. All are decoration: pointerEvents none.
 */

/** A wave band twice the screen wide, sliding one screen-width and repeating. */
export function WaveBand({
  width,
  top,
  height,
  amp,
  period,
  color,
  duration,
  reverse,
  calm,
}: {
  width: number;
  top: number;
  height: number;
  amp: number;
  period: number;
  color: string;
  duration: number;
  reverse?: boolean;
  calm: boolean;
}) {
  const n = Math.max(2, Math.round(width / period));
  const per = width / n; // a whole number of crests per screen, so the loop is seamless
  let d = `M0 ${amp} q${per / 4} ${-amp} ${per / 2} 0`;
  for (let i = 1; i < n * 4; i++) d += ` t${per / 2} 0`;
  d += ` V${height} H0 Z`;

  const x = useSharedValue(reverse ? -width : 0);
  useEffect(() => {
    if (calm || width <= 0) {
      cancelAnimation(x);
      return;
    }
    x.value = reverse ? -width : 0;
    x.value = withRepeat(withTiming(reverse ? 0 : -width, { duration, easing: Easing.linear }), -1, false);
  }, [calm, width, duration, reverse, x]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: top - amp, width: width * 2, height }, st]}>
      <Svg width={width * 2} height={height}>
        <Path d={d} fill={color} />
      </Svg>
    </Animated.View>
  );
}

export function Cloud({ width, top, scale = 1, duration, offset, calm }: { width: number; top: number; scale?: number; duration: number; offset: number; calm: boolean }) {
  const w = 110 * scale;
  const x = useSharedValue(offset * (width + w) - w);
  useEffect(() => {
    if (calm || width <= 0) return;
    const start = x.value;
    const first = ((width + 20 - start) / (width + 20 + w)) * duration;
    x.value = withSequence(
      withTiming(width + 20, { duration: first, easing: Easing.linear }),
      withRepeat(withSequence(withTiming(-w, { duration: 0 }), withTiming(width + 20, { duration, easing: Easing.linear })), -1),
    );
    return () => cancelAnimation(x);
  }, [calm, width, duration, w, x]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top, width: w, height: 40 * scale }, st]}>
      <Svg width={w} height={40 * scale} viewBox="0 0 110 40">
        <Rect x={0} y={16} width={110} height={24} rx={12} fill="#FFFFFF" />
        <Rect x={24} y={2} width={52} height={28} rx={14} fill="#FFFFFF" />
      </Svg>
    </Animated.View>
  );
}

/** Rising bubble rings and little glints on the water surface. */
export function Bubble({ x, y, r, delay, calm }: { x: number; y: number; r: number; delay: number; calm: boolean }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 5000, easing: Easing.in(Easing.quad) }), -1));
    return () => cancelAnimation(p);
  }, [calm, delay, p]);
  const st = useAnimatedStyle(() => ({
    opacity: calm ? 0.6 : p.value < 0.2 ? p.value * 4 : 0.8 * (1 - p.value),
    transform: [{ translateY: -140 * p.value }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left: x, top: y, width: r, height: r, borderRadius: r, borderWidth: 2, borderColor: '#FFFFFF' }, st]}
    />
  );
}

export function Glint({ x, y, w, delay, calm }: { x: number; y: number; w: number; delay: number; calm: boolean }) {
  const p = useSharedValue(calm ? 0.6 : 0);
  useEffect(() => {
    if (calm) return;
    p.value = withDelay(delay, withRepeat(withSequence(withTiming(0.9, { duration: 1600 }), withTiming(0, { duration: 1600 })), -1));
    return () => cancelAnimation(p);
  }, [calm, delay, p]);
  const st = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scaleX: 0.4 + 0.6 * p.value }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x, top: y, width: w, height: 3, borderRadius: 2, backgroundColor: '#FFFFFF' }, st]} />;
}

// ─── one-shot effects ──────────────────────────────────────────────

export function Ripple({ x, y, big = 1 }: { x: number; y: number; big?: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: 1300, easing: Easing.out(Easing.quad) });
  }, [p]);
  const w = 140 * big;
  const h = 44 * big;
  const st = useAnimatedStyle(() => ({ opacity: 1 - p.value, transform: [{ scale: 0.25 + 0.75 * p.value }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left: x - w / 2, top: y - h / 2, width: w, height: h, borderRadius: w, borderWidth: 3, borderColor: '#FFFFFF' }, st]}
    />
  );
}

export function Drop({ x, y, dx, up, r }: { x: number; y: number; dx: number; up: number; r: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 750, easing: Easing.linear });
  }, [t]);
  const st = useAnimatedStyle(() => {
    const k = t.value;
    // a little parabola: up, then back into the water
    const yy = -up * 4 * k * (1 - k) + 12 * k;
    return { opacity: k > 0.85 ? (1 - k) / 0.15 : 1, transform: [{ translateX: dx * k }, { translateY: yy }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: palette.seaMid }, st]}
    />
  );
}

export function Heart({ x, y, delay, drift }: { x: number; y: number; delay: number; drift: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: 1500, easing: Easing.out(Easing.quad) }));
  }, [t, delay]);
  const st = useAnimatedStyle(() => ({
    opacity: t.value === 0 ? 0 : 1 - t.value,
    transform: [{ translateX: drift * t.value }, { translateY: -80 * t.value }, { scale: 0.6 + 0.6 * t.value }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x - 11, top: y - 10 }, st]}>
      <Svg width={22} height={20} viewBox="0 0 22 20">
        <Path d="M11 18 C4 13 1 9.5 1 6 A4.8 4.8 0 0 1 11 4 A4.8 4.8 0 0 1 21 6 C21 9.5 18 13 11 18 Z" fill={palette.coral} stroke={palette.ink} strokeWidth={1.8} strokeLinejoin="round" />
      </Svg>
    </Animated.View>
  );
}

export function Sun({ x, y }: { x: number; y: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x - 64, top: y - 64, width: 128, height: 128, borderRadius: 64, backgroundColor: '#EAF6FB', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: palette.skyGlow }} />
    </View>
  );
}
