import { useEffect, useId, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';
import { motion, palette } from '../design/tokens';
import { useCalmMotion } from '../state/settings';
import { useWardrobe, type HatId } from '../state/wardrobe';

/**
 * Mullie (멀리) — a small whale who carries your mistakes further out to sea.
 * Flat, ink-outlined, drawn in code. The props (mood + reaction + accessory)
 * are the contract any future rigged version must honour.
 */
export type MullieMood = 'idle' | 'happy' | 'encourage' | 'thinking' | 'celebrate' | 'wave' | 'sleepy' | 'surprised';

const INK = palette.ink;
const BODY = 'M26 82 C26 54 50 38 78 38 C104 38 118 58 116 80 C114 102 96 114 70 114 C44 114 26 104 26 82 Z';
const W = 128;
const H = 130;

export function Mullie({
  size = 140,
  mood = 'idle',
  reaction = 0,
  accessory,
  blush = false,
  look = 0,
  bob = true,
}: {
  size?: number;
  mood?: MullieMood;
  /** Bump this number to replay the reaction for the current mood. */
  reaction?: number;
  /** Defaults to the hat the user is wearing in 꾸미기. */
  accessory?: HatId | 'none';
  blush?: boolean;
  /** −1…1: where the eyes look, left to right. */
  look?: number;
  /** Gentle idle bob. Turn off when a parent drives the position (the sea home). */
  bob?: boolean;
}) {
  const calm = useCalmMotion();
  const worn = useWardrobe((s) => s.hat);
  const hat = accessory === undefined ? worn : accessory === 'none' ? null : accessory;
  const clipId = `wb${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  const breath = useSharedValue(0);
  const lift = useSharedValue(0);
  const squash = useSharedValue(0);
  const tilt = useSharedValue(0);
  const spout = useSharedValue(1);
  const [blinking, setBlinking] = useState(false);

  // Idle life: a slow bob and the odd spout puff (UI thread only).
  useEffect(() => {
    if (calm) return;
    if (bob) breath.value = withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }), -1, true);
    spout.value = withRepeat(
      withSequence(withDelay(5200, withTiming(1.45, { duration: 220 })), withSpring(1, motion.pop)),
      -1,
    );
  }, [calm, bob, breath, spout]);

  // Blinking is a rare state flip, cheap on the JS thread.
  useEffect(() => {
    if (calm) return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        setBlinking(true);
        t = setTimeout(() => {
          setBlinking(false);
          loop();
        }, 130);
      }, 2400 + Math.random() * 2600);
    };
    loop();
    return () => clearTimeout(t);
  }, [calm]);

  // One-shot reactions.
  useEffect(() => {
    if (calm || reaction === 0) return;
    const hop = (h: number) =>
      withSequence(withTiming(-h, { duration: 160, easing: Easing.out(Easing.quad) }), withSpring(0, motion.pop));
    spout.value = withSequence(withTiming(1.5, { duration: 160 }), withSpring(1, motion.pop));
    switch (mood) {
      case 'happy':
        squash.value = withSequence(withTiming(-0.6, { duration: 120 }), withTiming(1, { duration: 150 }), withSpring(0, motion.pop));
        lift.value = withDelay(110, hop(20));
        break;
      case 'celebrate':
        lift.value = withSequence(hop(26), hop(18), hop(10));
        tilt.value = withSequence(withTiming(-8, { duration: 120 }), withTiming(8, { duration: 200 }), withSpring(0, motion.pop));
        break;
      case 'encourage':
        // A small "you've got this" nod — never a shake of the head.
        tilt.value = withSequence(withTiming(-6, { duration: 140 }), withSpring(0, motion.pop));
        lift.value = withSequence(withTiming(4, { duration: 120 }), withSpring(0, motion.pop));
        break;
      case 'wave':
        tilt.value = withSequence(withTiming(6, { duration: 160 }), withTiming(-6, { duration: 160 }), withSpring(0, motion.pop));
        break;
      default:
        break;
    }
  }, [reaction, mood, calm, lift, squash, tilt, spout]);

  const wrap = useAnimatedStyle(() => {
    const s = squash.value;
    return {
      transform: [
        { translateY: lift.value - 3 * breath.value },
        { rotate: `${tilt.value + (mood === 'thinking' ? -5 : 0)}deg` },
        { scaleX: 1 + 0.07 * s },
        { scaleY: 1 - 0.09 * s },
      ],
    };
  });
  const spoutStyle = useAnimatedStyle(() => ({ transform: [{ scale: spout.value }] }));

  const h = (size * H) / W;
  const cheer = mood === 'celebrate' || mood === 'wave';

  return (
    <View style={{ width: size, height: h }} accessibilityRole="image" accessibilityLabel="고래 멀리">
      <Animated.View style={[{ width: size, height: h, transformOrigin: '50% 90%' }, wrap]}>
        {mood !== 'sleepy' && (
          <Animated.View style={[{ position: 'absolute', width: size, height: h, transformOrigin: '51.5% 27.7%' }, spoutStyle]}>
            <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
              <Path d="M66 36 C63 26 66 17 73 11" stroke={palette.blueDeep} strokeWidth={3.6} strokeLinecap="round" fill="none" />
              <Path d="M66 36 C72 28 80 26 88 27" stroke={palette.blueDeep} strokeWidth={3.6} strokeLinecap="round" fill="none" />
              <Path d="M58 14 c-3 4 -3 7 0 8 c3 -1 3 -4 0 -8 Z" fill="#D7E1FB" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
              <Path d="M95 20 c-2.6 3.4 -2.6 6 0 7 c2.6 -1 2.6 -3.6 0 -7 Z" fill="#D7E1FB" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
            </Svg>
          </Animated.View>
        )}
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
          <Defs>
            <ClipPath id={clipId}>
              <Path d={BODY} />
            </ClipPath>
          </Defs>
          {/* tail */}
          <Path d="M24 80 C14 74 6 66 5 56 C14 58 20 64 23 70 C22 62 26 54 32 50 C33 60 32 70 30 78 Z" fill={palette.blue} stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
          {/* flippers */}
          {cheer ? (
            <G>
              <Path d="M34 78 C22 72 16 60 18 50 C28 54 36 64 40 74 Z" fill="#7C98E6" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
              <Path d="M108 76 C118 68 122 56 119 46 C110 52 104 62 102 72 Z" fill="#7C98E6" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
            </G>
          ) : (
            <G>
              <Path d="M40 100 C30 108 22 110 16 108 C20 100 30 96 40 96 Z" fill="#7C98E6" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
              <Path d="M104 100 C112 108 120 110 126 107 C122 99 112 95 104 96 Z" fill="#7C98E6" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
            </G>
          )}
          {/* body with shade, belly and highlight */}
          <Path d={BODY} fill={palette.blue} />
          <G clipPath={`url(#${clipId})`}>
            <Ellipse cx={112} cy={104} rx={40} ry={34} fill="#7895E3" />
            <Path d="M30 96 C50 110 96 112 120 92 V130 H30 Z" fill="#E6ECFC" />
            <Path d="M48 104 C56 108 64 109 72 109" stroke="#C9D5F6" strokeWidth={2} fill="none" strokeLinecap="round" />
            <Ellipse cx={50} cy={56} rx={11} ry={5.5} rotation={-32} origin="50,56" fill="#FFFFFF" opacity={0.55} />
            <Circle cx={64} cy={50} r={2.6} fill="#FFFFFF" opacity={0.55} />
          </G>
          <Path d={BODY} fill="none" stroke={INK} strokeWidth={3} />
          {/* cheeks */}
          <Ellipse cx={58} cy={84} rx={blush ? 10 : 7} ry={blush ? 6 : 4.5} fill={blush ? '#FF6A45' : palette.coral} opacity={blush ? 0.7 : 0.45} />
          <Ellipse cx={106} cy={84} rx={blush ? 10 : 7} ry={blush ? 6 : 4.5} fill={blush ? '#FF6A45' : palette.coral} opacity={blush ? 0.7 : 0.45} />
          <Eyes mood={mood} blinking={blinking} look={look} />
          <Mouth mood={mood} />
          {mood === 'sleepy' && (
            <G>
              <Path d="M104 30 h8 l-8 9 h8" stroke={palette.blueDeep} strokeWidth={2.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              <Path d="M116 18 h6 l-6 7 h6" stroke={palette.blueDeep} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            </G>
          )}
          {hat === 'captain_hat' && (
            <G rotation={14} origin="92,40">
              <Path d="M76 42 C76 30 108 30 108 42 Z" fill="#FFFFFF" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
              <Rect x={74} y={40} width={36} height={7} rx={3.5} fill={palette.navy} stroke={INK} strokeWidth={2.4} />
              <Circle cx={92} cy={30} r={3} fill={palette.coral} stroke={INK} strokeWidth={2} />
            </G>
          )}
          {hat === 'beanie' && (
            <G rotation={10} origin="88,40">
              <Path d="M68 46 C68 26 108 26 108 46 Z" fill={palette.coral} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
              <Rect x={66} y={42} width={44} height={8} rx={4} fill="#FFB39A" stroke={INK} strokeWidth={2.4} />
              <Circle cx={88} cy={24} r={5} fill="#FFFFFF" stroke={INK} strokeWidth={2.2} />
            </G>
          )}
        </Svg>
      </Animated.View>
    </View>
  );
}

function Eyes({ mood, blinking, look }: { mood: MullieMood; blinking: boolean; look: number }) {
  if (mood === 'happy' || mood === 'celebrate' || mood === 'wave') {
    return (
      <G>
        {[70, 94].map((x) => (
          <Path key={x} d={`M${x - 6} 73 Q${x} 65 ${x + 6} 73`} stroke={INK} strokeWidth={3.2} strokeLinecap="round" fill="none" />
        ))}
      </G>
    );
  }
  if (mood === 'sleepy' || blinking) {
    return (
      <G>
        {[70, 94].map((x) => (
          <Path key={x} d={`M${x - 6} 71 Q${x} 77 ${x + 6} 71`} stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none" />
        ))}
      </G>
    );
  }
  const dx = Number.isFinite(look) ? Math.max(-1, Math.min(1, look)) * 2.5 : 0;
  const up = mood === 'thinking' || mood === 'surprised';
  return (
    <G>
      {[70, 94].map((x) => (
        <G key={x}>
          <Ellipse cx={x + dx} cy={72} rx={5} ry={6.3} fill={INK} />
          <Circle cx={x + dx + (up ? 0.5 : 1.8)} cy={up ? 68 : 69.5} r={1.8} fill="#FFFFFF" />
        </G>
      ))}
      {mood === 'encourage' && <Path d="M63 62 L75 65 M101 62 L89 65" stroke={INK} strokeWidth={3} strokeLinecap="round" />}
    </G>
  );
}

function Mouth({ mood }: { mood: MullieMood }) {
  switch (mood) {
    case 'happy':
    case 'celebrate':
    case 'wave':
      return (
        <G>
          <Path d="M73 84 Q82 98 91 84 Z" fill={INK} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          <Path d="M77 90 Q82 94 87 90" stroke="#FF8E7A" strokeWidth={3} strokeLinecap="round" fill="none" />
        </G>
      );
    case 'thinking':
    case 'surprised':
      return <Circle cx={84} cy={88} r={3.2} fill="none" stroke={INK} strokeWidth={2.6} />;
    case 'sleepy':
      return <Path d="M78 87 Q82 89 86 87" stroke={INK} strokeWidth={2.6} strokeLinecap="round" fill="none" />;
    case 'encourage':
      return <Path d="M75 87 Q82 92 89 87" stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none" />;
    default:
      return <Path d="M76 86 Q82 91 88 86" stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none" />;
  }
}
