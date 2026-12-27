export const colors = {
  primary: '#0F3D3E',
  primaryLight: '#1E6566',
  primarySoft: '#E6F2F2',
  accent: '#C99A4E',
  accentSoft: '#FBF4E7',

  background: '#F5F7F8',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF2F4',
  border: '#DCE3E7',
  borderStrong: '#B9C6CD',

  text: '#132026',
  textSecondary: '#4E626C',
  textMuted: '#7A8E98',
  textInverse: '#FFFFFF',

  success: '#1D7A53',
  successSoft: '#E7F6EE',
  warning: '#B4690E',
  warningSoft: '#FDF3E3',
  danger: '#B42318',
  dangerSoft: '#FEECEB',
  info: '#175CD3',
  infoSoft: '#EBF3FE',
  neutral: '#475467',
  neutralSoft: '#F2F4F7',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const typography = {
  title: { fontSize: 24, fontWeight: '700' as const, color: colors.text },
  heading: { fontSize: 18, fontWeight: '700' as const, color: colors.text },
  subheading: { fontSize: 15, fontWeight: '600' as const, color: colors.text },
  body: { fontSize: 14, fontWeight: '400' as const, color: colors.text },
  caption: { fontSize: 12, fontWeight: '500' as const, color: colors.textSecondary },
  micro: { fontSize: 11, fontWeight: '600' as const, color: colors.textMuted },
} as const;
