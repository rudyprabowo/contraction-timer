import { ThemeMode, VisualStyle } from '../types/contraction';

export interface ThemePalette {
  mode: ThemeMode;
  bg: string;
  surface: string;
  elevated: string;
  border: string;
  hairline: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  activeAccent: string;
  activeSurface: string;
  restAccent: string;
  restSurface: string;
  warning: string;
  warningSurface: string;
  danger: string;
  dangerSurface: string;
  onAccent: string;
}

const SANCTUARY_DARK: ThemePalette = {
  mode: 'dark',
  bg: '#121110',
  surface: '#1A1816',
  elevated: '#24211E',
  border: 'rgba(245, 240, 234, 0.08)',
  hairline: 'rgba(245, 240, 234, 0.09)',
  textPrimary: '#F4EFE8',
  textSecondary: '#A8A095',
  textMuted: '#756E65',
  activeAccent: '#E07E62',
  activeSurface: '#2E1E19',
  restAccent: '#82AD9F',
  restSurface: '#182420',
  warning: '#DFB062',
  warningSurface: '#2C2316',
  danger: '#D96E6E',
  dangerSurface: '#2F1C1C',
  onAccent: '#121110',
};

const SANCTUARY_LIGHT: ThemePalette = {
  mode: 'light',
  bg: '#F8F4EE',
  surface: '#F0EAE1',
  elevated: '#E7DFD3',
  border: 'rgba(31, 29, 27, 0.08)',
  hairline: 'rgba(31, 29, 27, 0.10)',
  textPrimary: '#1E1B18',
  textSecondary: '#665E55',
  textMuted: '#8F867B',
  activeAccent: '#C2593E',
  activeSurface: '#F5E4DE',
  restAccent: '#467868',
  restSurface: '#E2EDE9',
  warning: '#A6721F',
  warningSurface: '#F4E9D6',
  danger: '#BA4747',
  dangerSurface: '#F4E1E1',
  onAccent: '#FAF7F2',
};

const JOURNAL_DARK: ThemePalette = {
  mode: 'dark',
  bg: '#1A1613',
  surface: '#221D19',
  elevated: '#2C2520',
  border: 'rgba(235, 222, 206, 0.12)',
  hairline: 'rgba(235, 222, 206, 0.12)',
  textPrimary: '#EFE5D8',
  textSecondary: '#B2A391',
  textMuted: '#7D6F60',
  activeAccent: '#D97B59',
  activeSurface: '#33221A',
  restAccent: '#8FA88F',
  restSurface: '#1F261F',
  warning: '#D8A95E',
  warningSurface: '#312618',
  danger: '#CF6A62',
  dangerSurface: '#331E1C',
  onAccent: '#1A1613',
};

const JOURNAL_LIGHT: ThemePalette = {
  mode: 'light',
  bg: '#F4EFE6',
  surface: '#EBE4D8',
  elevated: '#E2D9C9',
  border: 'rgba(54, 42, 30, 0.13)',
  hairline: 'rgba(54, 42, 30, 0.14)',
  textPrimary: '#2B2118',
  textSecondary: '#68594A',
  textMuted: '#918271',
  activeAccent: '#B55336',
  activeSurface: '#EEDFD8',
  restAccent: '#4F6E52',
  restSurface: '#DFE7DE',
  warning: '#9A691B',
  warningSurface: '#EFE4CE',
  danger: '#A9443C',
  dangerSurface: '#EFDFDD',
  onAccent: '#F8F4EE',
};

const PRECISION_DARK: ThemePalette = {
  mode: 'dark',
  bg: '#0E0F10',
  surface: '#161819',
  elevated: '#1E2022',
  border: 'rgba(240, 240, 236, 0.14)',
  hairline: 'rgba(240, 240, 236, 0.12)',
  textPrimary: '#F0F0EC',
  textSecondary: '#9EA2A6',
  textMuted: '#686D72',
  activeAccent: '#E86A42',
  activeSurface: '#261712',
  restAccent: '#69B09C',
  restSurface: '#12201C',
  warning: '#E5B24C',
  warningSurface: '#261F10',
  danger: '#E05E5E',
  dangerSurface: '#281515',
  onAccent: '#0E0F10',
};

const PRECISION_LIGHT: ThemePalette = {
  mode: 'light',
  bg: '#F2F1EE',
  surface: '#E8E6E1',
  elevated: '#DFDDD7',
  border: 'rgba(20, 22, 24, 0.14)',
  hairline: 'rgba(20, 22, 24, 0.14)',
  textPrimary: '#161718',
  textSecondary: '#585C61',
  textMuted: '#83878C',
  activeAccent: '#D14F28',
  activeSurface: '#F3DFD8',
  restAccent: '#2E7D67',
  restSurface: '#DCEAE5',
  warning: '#A67210',
  warningSurface: '#F2E7D1',
  danger: '#B83939',
  dangerSurface: '#F1DDDD',
  onAccent: '#FFFFFF',
};

export function getPalette(mode: ThemeMode, visualStyle: VisualStyle = 'sanctuary'): ThemePalette {
  if (visualStyle === 'journal') {
    return mode === 'light' ? JOURNAL_LIGHT : JOURNAL_DARK;
  }
  if (visualStyle === 'precision') {
    return mode === 'light' ? PRECISION_LIGHT : PRECISION_DARK;
  }
  return mode === 'light' ? SANCTUARY_LIGHT : SANCTUARY_DARK;
}
