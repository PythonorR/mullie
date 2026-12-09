import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { palette } from '../design/tokens';

/**
 * Custom icon set — same 2.5px ink stroke as the rest of the UI, round caps,
 * one flat accent colour when active. No icon fonts, no sparkles.
 */
type P = { size?: number; active?: boolean };
const S = 2.5;

export function IconHome({ size = 28, active }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Path d="M4 13 L14 4 L24 13 V24 H4 Z" fill={active ? palette.lime : 'none'} stroke={palette.ink} strokeWidth={S} strokeLinejoin="round" />
      <Path d="M11 24 V17 H17 V24" fill="none" stroke={palette.ink} strokeWidth={S} strokeLinejoin="round" />
    </Svg>
  );
}

export function IconCapture({ size = 28, active }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Rect x={3} y={8} width={22} height={16} rx={4} fill={active ? palette.coral : 'none'} stroke={palette.ink} strokeWidth={S} />
      <Path d="M10 8 L12 4.5 H16 L18 8" fill="none" stroke={palette.ink} strokeWidth={S} strokeLinejoin="round" />
      <Circle cx={14} cy={16} r={4} fill={palette.paper} stroke={palette.ink} strokeWidth={S} />
    </Svg>
  );
}

export function IconPlay({ size = 28, active }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Path d="M8 5 L23 14 L8 23 Z" fill={active ? palette.lime : 'none'} stroke={palette.ink} strokeWidth={S} strokeLinejoin="round" />
    </Svg>
  );
}

export function IconProgress({ size = 28, active }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      {/* three connected nodes — a tiny skill tree */}
      <Path d="M8 20 L14 9 L20 20" fill="none" stroke={palette.ink} strokeWidth={S} strokeLinecap="round" />
      <Circle cx={14} cy={8} r={4} fill={active ? palette.blue : palette.paper} stroke={palette.ink} strokeWidth={S} />
      <Circle cx={7} cy={21} r={4} fill={palette.paper} stroke={palette.ink} strokeWidth={S} />
      <Circle cx={21} cy={21} r={4} fill={active ? palette.lime : palette.paper} stroke={palette.ink} strokeWidth={S} />
    </Svg>
  );
}

export function IconProfile({ size = 28, active }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Circle cx={14} cy={10} r={5} fill={active ? palette.sun : 'none'} stroke={palette.ink} strokeWidth={S} />
      <Path d="M5 24 C 6 17 22 17 23 24" fill="none" stroke={palette.ink} strokeWidth={S} strokeLinecap="round" />
    </Svg>
  );
}

export function IconFlame({ size = 22, lit = true }: { size?: number; lit?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 22 22">
      <Path
        d="M11 2 C 13 6 18 8 18 13.5 C 18 17.5 15 20 11 20 C 7 20 4 17.5 4 13.5 C 4 10 6 8.5 7.5 7 C 7.5 9.5 9 10.5 10 10.5 C 10 7 9.5 5 11 2 Z"
        fill={lit ? palette.coral : palette.creamDeep}
        stroke={palette.ink}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function IconSpark({ size = 22 }: { size?: number }) {
  // XP gem — a faceted seed, not the generic AI sparkle.
  return (
    <Svg width={size} height={size} viewBox="0 0 22 22">
      <Path d="M11 2 L19 9 L11 20 L3 9 Z" fill={palette.sun} stroke={palette.ink} strokeWidth={2} strokeLinejoin="round" />
      <Path d="M3 9 H19 M11 2 L8 9 L11 20 L14 9 Z" fill="none" stroke={palette.ink} strokeWidth={1.5} strokeLinejoin="round" />
    </Svg>
  );
}

export function IconFlag({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Path d="M4 18 V3 M4 3 H15 L12.5 7 L15 11 H4" fill="none" stroke={palette.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function IconClose({ size = 22 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 22 22">
      <Path d="M5 5 L17 17 M17 5 L5 17" stroke={palette.ink} strokeWidth={2.8} strokeLinecap="round" />
    </Svg>
  );
}

export function IconLock({ size = 22 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 22 22">
      <Path d="M7 10 V7 a4 4 0 0 1 8 0 V10" fill="none" stroke={palette.ink} strokeWidth={2.2} strokeLinecap="round" />
      <Rect x={4.5} y={10} width={13} height={9} rx={2.5} fill={palette.paper} stroke={palette.ink} strokeWidth={2.2} />
    </Svg>
  );
}

/** 진주 — the pearl Mullie collects. 1 pearl per XP. */
export function IconPearl({ size = 22 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9} fill="#E9EEFC" />
      <Path d="M12 3 A9 9 0 0 1 12 21 A7 9 0 0 0 12 3 Z" fill="#C7D3F5" />
      <Path d="M6.5 8.5 a3 2 -30 1 0 5 -2.8 a3 2 -30 1 0 -5 2.8 Z" fill="#FFFFFF" />
    </Svg>
  );
}

/** Streak: a two-tone flame, no outline — sits in the HUD next to the pearl. */
export function IconStreak({ size = 22, lit = true }: { size?: number; lit?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2 C16 7 19 10 19 14.5 A7 7 0 0 1 5 14.5 C5 10 8 7 12 2 Z" fill={lit ? palette.coral : palette.creamDeep} />
      <Path d="M12 9 C14 12 15.5 13.5 15.5 15.5 A3.5 3.5 0 0 1 8.5 15.5 C8.5 13.5 10 12 12 9 Z" fill={lit ? palette.sun : '#FFFFFF'} />
    </Svg>
  );
}

export function IconBook({ size = 22, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M4 5 C7 4 10 4 12 6 C14 4 17 4 20 5 V19 C17 18 14 18 12 20 C10 18 7 18 4 19 Z M12 6 V20" stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}

export function IconGear({ size = 22 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={3.2} fill="none" stroke={palette.ink} strokeWidth={2} />
      <Path
        d="M12 2.8 V5.2 M12 18.8 V21.2 M2.8 12 H5.2 M18.8 12 H21.2 M5.5 5.5 L7.2 7.2 M16.8 16.8 L18.5 18.5 M5.5 18.5 L7.2 16.8 M16.8 7.2 L18.5 5.5"
        stroke={palette.ink}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Circle cx={12} cy={12} r={6.6} fill="none" stroke={palette.ink} strokeWidth={2} />
    </Svg>
  );
}

export function IconCheck({ size = 24, color = palette.limeDeep }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M5 12.5 L10 17.5 L19 7" stroke={color} strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/* ---- tab icons (v2): each tab owns one colour, filled only while selected ---- */

export function TabHome({ size = 28, active }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Path d="M4 13 L14 4.5 L24 13 V23 a1.5 1.5 0 0 1 -1.5 1.5 H5.5 A1.5 1.5 0 0 1 4 23 Z" fill={active ? palette.coral : 'none'} stroke={palette.ink} strokeWidth={S} strokeLinejoin="round" />
      <Path d="M11.5 24.5 V18 H16.5 V24.5" fill={active ? palette.paper : 'none'} stroke={palette.ink} strokeWidth={S} strokeLinejoin="round" />
    </Svg>
  );
}

export function TabCamera({ size = 28, active }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Rect x={3} y={8} width={22} height={16} rx={4} fill={active ? palette.blue : 'none'} stroke={palette.ink} strokeWidth={S} />
      <Path d="M10 8 L12 4.5 H16 L18 8" fill="none" stroke={palette.ink} strokeWidth={S} strokeLinejoin="round" />
      <Circle cx={14} cy={16} r={4} fill={palette.paper} stroke={palette.ink} strokeWidth={S} />
    </Svg>
  );
}

export function TabMap({ size = 28, active }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Path d="M3.5 7 L10 4.5 L18 7 L24.5 4.5 V21 L18 23.5 L10 21 L3.5 23.5 Z" fill={active ? palette.blueTint : 'none'} stroke={palette.ink} strokeWidth={S} strokeLinejoin="round" />
      <Path d="M10 4.5 V21 M18 7 V23.5" stroke={palette.ink} strokeWidth={2} />
      {active && <Path d="M6.5 16 Q 10 11 13.5 14 T 21 10" fill="none" stroke={palette.coral} strokeWidth={2.2} strokeLinecap="round" strokeDasharray="0.1 3.6" />}
    </Svg>
  );
}

export function TabHat({ size = 28, active }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Path d="M6 17 C 6 9 22 9 22 17 Z" fill={active ? palette.paper : 'none'} stroke={palette.ink} strokeWidth={S} strokeLinejoin="round" />
      <Path d="M3.5 17.5 H24.5 a0 0 0 0 1 0 0 c0 2.5 -2 4 -4 4 H7.5 c-2 0 -4 -1.5 -4 -4 Z" fill={active ? palette.navy : 'none'} stroke={palette.ink} strokeWidth={S} strokeLinejoin="round" />
      <Circle cx={14} cy={13.2} r={2} fill={active ? palette.sun : 'none'} stroke={palette.ink} strokeWidth={1.8} />
    </Svg>
  );
}

export function TabChart({ size = 28, active }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Rect x={4} y={14} width={5.5} height={10} rx={1.5} fill={active ? palette.limeTint : 'none'} stroke={palette.ink} strokeWidth={S} />
      <Rect x={11.25} y={9} width={5.5} height={15} rx={1.5} fill={active ? palette.lime : 'none'} stroke={palette.ink} strokeWidth={S} />
      <Rect x={18.5} y={4} width={5.5} height={20} rx={1.5} fill={active ? palette.limeDeep : 'none'} stroke={palette.ink} strokeWidth={S} />
    </Svg>
  );
}

/** "다시 도전" arrow — used wherever a retry is offered. */
export function IconRetry({ size = 24, color = palette.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 30 30">
      <Path d="M23 11 A9 9 0 1 0 24 17" fill="none" stroke={color} strokeWidth={2.8} strokeLinecap="round" />
      <Path d="M18 10 L24 11 L24 5" fill="none" stroke={color} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
