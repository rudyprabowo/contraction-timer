import { ThemeMode } from '../types/contraction';

export interface ThemePalette {
  mode: ThemeMode;
  bg: string;
  surface: string;
  elevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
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

export const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  bg: '#141312',
  surface: '#1E1C1A',
  elevated: '#292623',
  border: '#35312D',
  textPrimary: '#F5F2EE',
  textSecondary: '#B8B0A6',
  activeAccent: '#E07A5F',
  activeSurface: '#3A231E',
  restAccent: '#7FA99B',
  restSurface: '#1C2A26',
  warning: '#E5B567',
  warningSurface: '#352B1B',
  danger: '#D96B6B',
  dangerSurface: '#382020',
  onAccent: '#141312',
};

export const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  bg: '#FAF7F2',
  surface: '#FFFFFF',
  elevated: '#F2ECE4',
  border: '#E5DDD3',
  textPrimary: '#1F1D1B',
  textSecondary: '#5E574F',
  activeAccent: '#C96045',
  activeSurface: '#FBECE8',
  restAccent: '#4B7F6E',
  restSurface: '#EAF3F0',
  warning: '#B8822A',
  warningSurface: '#F9F0E1',
  danger: '#C44D4D',
  dangerSurface: '#FAEAEA',
  onAccent: '#FFFFFF',
};

export function getPalette(mode: ThemeMode): ThemePalette {
  return mode === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
}
