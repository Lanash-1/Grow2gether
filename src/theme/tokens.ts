/**
 * Design tokens for Grow2gether.
 *
 * The look is bold and gamified: saturated accents, dark outlines, and hard
 * offset edges instead of soft shadows. Every accent is paired with a deeper
 * shade used for the pressed edge of buttons and cards.
 */

export const palette = {
  ink: '#1F1A3A',
  cream: '#FFF7E8',
  white: '#FFFFFF',
  night: '#14122B',

  leaf: '#2ED573',
  leafDeep: '#1FA856',
  sun: '#FFC531',
  sunDeep: '#E09B00',
  coral: '#FF6B6B',
  coralDeep: '#D94848',
  sky: '#45B7FF',
  skyDeep: '#1F8FDB',
  grape: '#9B6BFF',
  grapeDeep: '#7445E0',
  pink: '#FF7EB6',
  pinkDeep: '#E0559A',
} as const;

export type AccentName = 'leaf' | 'sun' | 'coral' | 'sky' | 'grape' | 'pink';

export const accents: Record<AccentName, { face: string; edge: string }> = {
  leaf: { face: palette.leaf, edge: palette.leafDeep },
  sun: { face: palette.sun, edge: palette.sunDeep },
  coral: { face: palette.coral, edge: palette.coralDeep },
  sky: { face: palette.sky, edge: palette.skyDeep },
  grape: { face: palette.grape, edge: palette.grapeDeep },
  pink: { face: palette.pink, edge: palette.pinkDeep },
};

export type Theme = {
  scheme: 'light' | 'dark';
  /** Page background. */
  bg: string;
  /** Cards and bars. */
  surface: string;
  /** Inset areas and selected rows. */
  surfaceAlt: string;
  /** Primary text. */
  text: string;
  /** Secondary text. */
  textSoft: string;
  /** Outline around cards, buttons and bars. */
  outline: string;
  /** Hard offset edge under cards. */
  edge: string;
  /** Text placed on any accent color. */
  onAccent: string;
  /**
   * Colored text on the page or a card: something went wrong, went well, or
   * is being celebrated. The accent colors themselves are too light or too
   * dark to read as text on one of the two themes, so these are tuned to
   * keep a contrast of at least 4.5 to 1 on every background.
   */
  danger: string;
  good: string;
  gold: string;
};

export const lightTheme: Theme = {
  scheme: 'light',
  bg: palette.cream,
  surface: palette.white,
  surfaceAlt: '#FFEBC7',
  text: palette.ink,
  textSoft: '#67627F',
  outline: palette.ink,
  edge: palette.ink,
  onAccent: palette.ink,
  danger: '#BF3434',
  good: '#137A3E',
  gold: '#8F5E00',
};

export const darkTheme: Theme = {
  scheme: 'dark',
  bg: palette.night,
  surface: '#221F45',
  surfaceAlt: '#2F2B5C',
  text: palette.cream,
  textSoft: '#B7B2D9',
  outline: '#0A0919',
  edge: '#0A0919',
  onAccent: palette.ink,
  danger: '#FF8A8A',
  good: palette.leaf,
  gold: palette.sun,
};

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const border = {
  width: 2,
  /** Height of the hard edge under buttons and cards. */
  edge: 4,
} as const;

export const fonts = {
  display: 'Fredoka_700Bold',
  displaySoft: 'Fredoka_600SemiBold',
  body: 'Nunito_600SemiBold',
  bodyBold: 'Nunito_700Bold',
  bodyHeavy: 'Nunito_800ExtraBold',
} as const;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40 },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32 },
  heading: { fontFamily: fonts.displaySoft, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  bodyBold: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fonts.bodyHeavy, fontSize: 14, lineHeight: 18 },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  tiny: { fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 16 },
} as const;

export type TextVariant = keyof typeof type;

export const layout = {
  /** Above this width the tab bar becomes a sidebar. */
  wideBreakpoint: 900,
  sidebarWidth: 248,
  contentMaxWidth: 720,
  /** Above this width a screen with secondary content shows it in a second column. */
  roomyBreakpoint: 1240,
  asideWidth: 380,
  tabBarHeight: 68,
} as const;
