// CleanLoop design tokens: three colours (white or black by theme, Fako forest, sage) in
// PayPal's design language: one heavy geometric display weight, pill buttons, flat 24 px
// cards, big numbers first and a floating pill navigation. See docs/design/references.md.

export const brand = {
  forest: '#1E3527',
  sage: '#A7B9A0',
  white: '#FFFFFF',
  black: '#000000',
} as const;

export interface Palette {
  scheme: 'light' | 'dark';
  bg: string;
  ink: string;
  muted: string;
  surface: string;
  surface2: string;
  line: string;
  primary: string;
  onPrimary: string;
  tonal: string;
  onTonal: string;
  hero: string;
  onHero: string;
  barOff: string;
  barDone: string;
  barNow: string;
  nav: string;
  navSelected: string;
  avatar: string;
  onAvatar: string;
  scrim: string;
  danger: string;
  shadow: string;
}

export const light: Palette = {
  scheme: 'light',
  bg: brand.white,
  ink: brand.black,
  muted: '#4A5A4F',
  surface: '#F1F4EF',
  surface2: '#E4EAE1',
  line: '#DCE3D8',
  primary: brand.forest,
  onPrimary: brand.white,
  tonal: 'rgba(30,53,39,0.08)',
  onTonal: brand.black,
  hero: brand.forest,
  onHero: brand.white,
  barOff: '#DCE3D8',
  barDone: brand.forest,
  barNow: brand.sage,
  nav: brand.white,
  navSelected: '#E4EAE1',
  avatar: brand.sage,
  onAvatar: brand.black,
  scrim: 'rgba(0,0,0,0.45)',
  // Errors stay in the palette: forest ink on a sage-tinted field with an icon and words.
  danger: brand.forest,
  shadow: 'rgba(12,24,16,0.14)',
};

export const dark: Palette = {
  scheme: 'dark',
  bg: brand.black,
  ink: brand.white,
  muted: '#A9B8AD',
  surface: '#111A14',
  surface2: '#1A281F',
  line: '#22332A',
  primary: brand.sage,
  onPrimary: brand.black,
  tonal: 'rgba(167,185,160,0.14)',
  onTonal: brand.white,
  hero: brand.forest,
  onHero: brand.white,
  barOff: '#24382B',
  barDone: '#4F6255',
  barNow: brand.sage,
  nav: '#111A14',
  navSelected: '#24382B',
  avatar: brand.forest,
  onAvatar: '#E3EADF',
  scrim: 'rgba(0,0,0,0.6)',
  danger: brand.sage,
  shadow: 'rgba(0,0,0,0.5)',
};

/** What stands on a forest field, in light and dark alike: white leads, sage follows. */
export const field: Palette = {
  ...dark,
  bg: brand.forest,
  muted: '#C6D2C1',
  surface: '#304A3A',
  surface2: '#3B5645',
  line: '#4A6453',
  primary: brand.white,
  tonal: 'rgba(255,255,255,0.16)',
  barOff: '#46604F',
  barDone: brand.white,
  avatar: brand.sage,
  onAvatar: brand.black,
};

export const radius = { sm: 12, md: 16, card: 24, hero: 32, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;

export const font = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_600SemiBold',
  bold: 'Figtree_700Bold',
  heavy: 'Figtree_800ExtraBold',
} as const;

// Type scale. Display sizes use the heavy weight with tight tracking, like PayPal Pro.
export const type = {
  display: { fontFamily: font.heavy, fontSize: 40, lineHeight: 40, letterSpacing: -1.4 },
  number: { fontFamily: font.heavy, fontSize: 56, lineHeight: 54, letterSpacing: -2.4 },
  h1: { fontFamily: font.heavy, fontSize: 30, lineHeight: 32, letterSpacing: -1 },
  h2: { fontFamily: font.heavy, fontSize: 22, lineHeight: 25, letterSpacing: -0.5 },
  title: { fontFamily: font.bold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, letterSpacing: -0.15 },
  label: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, letterSpacing: -0.1 },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 19, letterSpacing: -0.1 },
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0 },
  overline: { fontFamily: font.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.9 },
} as const;

export type TypeVariant = keyof typeof type;

// Material 3 Expressive springs, kept for motion even under the PayPal language.
export const motion = {
  spring: { damping: 14, stiffness: 260, mass: 0.8 },
  pressScale: 0.97,
  fast: 200,
} as const;

// The widest a phone layout grows before it centres, so tablets and the web get a column.
export const maxContentWidth = 720;
