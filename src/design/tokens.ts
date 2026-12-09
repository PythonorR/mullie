/**
 * Mullie design tokens (v2 · "the whale's sea"). See docs/02-design-system.md.
 *
 * Rules of thumb:
 * - Warm cream paper and a blue sea. Colour is used for *meaning* (lime =
 *   progress, coral = retry, blue = calm/info, sun = rewards).
 * - UI chrome uses soft sand outlines and a solid coloured "lip" under anything
 *   pressable. Thick ink outlines are reserved for the mascot and its world.
 * - No gradients, no glass, no soft drop shadows.
 */

export const palette = {
  cream: '#FFF8EC',
  creamDeep: '#EFE8DB',
  paper: '#FFFFFF',
  sand: '#EADFCB', // soft outline + lip for neutral cards
  sandDeep: '#D9CBB2',
  peach: '#FCE3CB',
  ink: '#252A24',
  inkSoft: '#5B6157',
  inkFaint: '#8E887A',
  muted: '#7A7466',
  lime: '#B9DE55',
  limeDeep: '#8DB232',
  limeTint: '#EAF5C9',
  coral: '#FF815C',
  coralDeep: '#D9603E',
  coralTint: '#FFE1D6',
  blue: '#8BA5EC',
  blueDeep: '#5E7FD6',
  blueTint: '#E4EAFB',
  navy: '#2F4A86',
  // the sea, back to front
  sky: '#DDF0F8',
  skyGlow: '#FFF6E3',
  seaFar: '#A9D6EB',
  seaMid: '#8CC4E2',
  sea: '#6FAFD6',
  seaDeep: '#5B9DCB',
  seaLip: '#4C8BB8',
  sun: '#FFD166', // rewards only
  sunDeep: '#E0AE3B',
  sunTint: '#FFF1C9',
} as const;

/** Font families (loaded in app/_layout.tsx). Jua = rounded display, Plex = text. */
export const font = {
  cute: 'Jua_400Regular',
  regular: 'IBMPlexSansKR_400Regular',
  medium: 'IBMPlexSansKR_500Medium',
  semi: 'IBMPlexSansKR_600SemiBold',
  bold: 'IBMPlexSansKR_700Bold',
} as const;

export const color = {
  bg: palette.cream,
  surface: palette.paper,
  line: palette.ink,
  text: palette.ink,
  textMuted: palette.inkSoft,
  textFaint: palette.inkFaint,
  primary: palette.lime,
  primaryLip: palette.limeDeep,
  retry: palette.coral,
  retryLip: palette.coralDeep,
  info: palette.blue,
  infoLip: palette.blueDeep,
  reward: palette.sun,
  rewardLip: palette.sunDeep,
} as const;

export const space = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;

/** UI outlines: soft sand. (The mascot keeps its own 2.5–3px ink line.) */
export const stroke = { width: 2, color: palette.sand } as const;
export const ink = { width: 2.5, color: palette.ink } as const;

/** Height of the solid lip under buttons. Press = translateY(lip). */
export const lip = { sm: 4, md: 5, lg: 6 } as const;

export const type = {
  // Display: Jua — rounded and friendly. Jua has one weight, so no fontWeight.
  display: { fontFamily: font.cute, fontSize: 34, lineHeight: 42 },
  title: { fontFamily: font.cute, fontSize: 25, lineHeight: 33 },
  heading: { fontFamily: font.cute, fontSize: 20, lineHeight: 27 },
  body: { fontFamily: font.medium, fontSize: 16, lineHeight: 25 },
  bodyStrong: { fontFamily: font.bold, fontSize: 16, lineHeight: 25 },
  label: { fontFamily: font.bold, fontSize: 13, lineHeight: 18, letterSpacing: 0.2 },
  caption: { fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  math: { fontFamily: font.semi, fontSize: 18, lineHeight: 27, fontVariant: ['tabular-nums' as const] },
} as const;

/** Motion: short and springy. Nothing blocks input for more than ~400ms. */
export const motion = {
  press: { damping: 15, stiffness: 420, mass: 0.6 },
  pop: { damping: 9, stiffness: 260, mass: 0.7 },
  settle: { damping: 18, stiffness: 180, mass: 1 },
  durations: { tap: 90, feedback: 220, celebrate: 650 },
} as const;

/** Thumb zone: primary actions live in the bottom ~40% of the screen. */
export const layout = { maxWidth: 520, bottomActionHeight: 64 } as const;
