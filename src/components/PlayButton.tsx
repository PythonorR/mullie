import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { color, lip as lipSize, motion, palette, radius, space, stroke } from '../design/tokens';
import { feedback } from '../services/feedback';
import { Txt } from './Txt';

type Tone = 'primary' | 'retry' | 'info' | 'reward' | 'plain';

const TONES: Record<Tone, { face: string; lip: string; text: 'default' | 'inverse' }> = {
  primary: { face: color.primary, lip: color.primaryLip, text: 'default' },
  retry: { face: color.retry, lip: color.retryLip, text: 'default' },
  info: { face: color.info, lip: color.infoLip, text: 'default' },
  reward: { face: color.reward, lip: color.rewardLip, text: 'default' },
  plain: { face: color.surface, lip: palette.sand, text: 'default' },
};

/**
 * The physical game button: a solid face sitting on a darker lip of its own
 * colour. Pressing pushes the face down onto the lip (no shadow, no gradient).
 */
export function PlayButton({
  label,
  onPress,
  tone = 'primary',
  size = 'md',
  disabled,
  icon,
  style,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  tone?: Tone;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
  accessibilityHint?: string;
}) {
  const t = TONES[disabled ? 'plain' : tone];
  const depth = lipSize[size];
  const press = useSharedValue(0);
  const faceStyle = useAnimatedStyle(() => ({ transform: [{ translateY: press.value * depth }] }));
  const h = size === 'lg' ? 64 : size === 'md' ? 54 : 42;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={() => {
        press.value = withSpring(1, motion.press);
        feedback.tap();
      }}
      onPressOut={() => {
        press.value = withSpring(0, motion.press);
      }}
      onPress={onPress}
      style={[{ height: h + depth }, style]}
    >
      <View style={[styles.lip, { top: depth, height: h, backgroundColor: t.lip }]} />
      <Animated.View
        style={[styles.face, { height: h, backgroundColor: t.face, opacity: disabled ? 0.6 : 1 }, tone === 'plain' || disabled ? styles.plainFace : null, faceStyle]}
      >
        {icon}
        <Txt variant={size === 'sm' ? 'label' : 'heading'} tone={t.text}>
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
    borderRadius: 18,
  },
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    paddingHorizontal: space.lg,
    borderRadius: 18,
  },
  plainFace: { borderWidth: stroke.width, borderColor: stroke.color },
});
