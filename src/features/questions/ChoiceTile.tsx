import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useEffect } from 'react';
import { color, lip, motion, palette, space, stroke } from '../../design/tokens';
import { Txt } from '../../components/Txt';
import { feedback } from '../../services/feedback';
import { useCalmMotion } from '../../state/settings';

export type TileState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dim';

const LOOK: Record<TileState, { face: string; edge: string; lip: string }> = {
  idle: { face: color.surface, edge: palette.sand, lip: palette.sand },
  selected: { face: '#EEF2FD', edge: palette.blue, lip: palette.blueDeep },
  correct: { face: '#F1F8DC', edge: '#A6CF45', lip: palette.limeDeep },
  wrong: { face: '#FFF0EA', edge: palette.coral, lip: palette.coralDeep },
  dim: { face: color.surface, edge: palette.sand, lip: palette.sand },
};

/** A pressable answer tile with a physical lip. Wrong = a light wobble, never a red alarm. */
export function ChoiceTile({
  label,
  state,
  onPress,
  disabled,
  badge,
  mono,
}: {
  label: string;
  state: TileState;
  onPress?: () => void;
  disabled?: boolean;
  badge?: string;
  mono?: boolean;
}) {
  const calm = useCalmMotion();
  const press = useSharedValue(0);
  const wobble = useSharedValue(0);
  const look = LOOK[state];

  useEffect(() => {
    if (state === 'wrong' && !calm) {
      wobble.value = withSequence(
        withTiming(-6, { duration: 50 }),
        withTiming(6, { duration: 70 }),
        withTiming(-3, { duration: 60 }),
        withSpring(0, motion.press),
      );
    }
  }, [state, calm, wobble]);

  const face = useAnimatedStyle(() => ({
    transform: [{ translateY: press.value * lip.sm }, { translateX: wobble.value }],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: state === 'selected', disabled }}
      disabled={disabled}
      onPressIn={() => {
        press.value = withSpring(1, motion.press);
        feedback.tap();
      }}
      onPressOut={() => {
        press.value = withSpring(0, motion.press);
      }}
      onPress={onPress}
      style={{ paddingBottom: lip.sm, opacity: state === 'dim' ? 0.55 : 1 }}
    >
      <View style={[styles.lip, { backgroundColor: look.lip }]} />
      <Animated.View style={[styles.face, { backgroundColor: look.face, borderColor: look.edge }, face]}>
        {badge ? (
          <View style={[styles.badge, { borderColor: look.edge }]}>
            <Txt variant="label">{badge}</Txt>
          </View>
        ) : null}
        <Txt variant={mono ? 'math' : 'bodyStrong'} style={{ flex: 1 }}>
          {label}
        </Txt>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lip: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: lip.sm,
    bottom: 0,
    borderRadius: 18,
  },
  face: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: 18,
    borderWidth: stroke.width,
  },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
