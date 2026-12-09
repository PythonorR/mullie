import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { color, motion, palette } from '../design/tokens';
import { useCalmMotion } from '../state/settings';

/** Chunky, springy progress bar with a highlight stripe — reads like a game HUD, not a chart. */
export function ProgressBar({ value, tint = color.primary, height = 16 }: { value: number; tint?: string; height?: number }) {
  const calm = useCalmMotion();
  const v = useSharedValue(value);
  useEffect(() => {
    const clamped = Math.max(0, Math.min(1, value));
    v.value = calm ? withTiming(clamped, { duration: 0 }) : withSpring(clamped, motion.settle);
  }, [value, calm, v]);

  const fill = useAnimatedStyle(() => ({ width: `${Math.max(0, v.value) * 100}%` }));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={[styles.track, { height, borderRadius: height }]}
    >
      <Animated.View style={[styles.fill, { backgroundColor: tint, borderRadius: height }, fill]}>
        <View style={[styles.shine, { borderRadius: height }]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    backgroundColor: palette.creamDeep,
    overflow: 'hidden',
  },
  fill: { height: '100%' },
  shine: {
    position: 'absolute',
    top: 3,
    left: 6,
    right: 6,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
});

