import { Platform } from 'react-native';
import { VisualStyle } from '../types/contraction';

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
});

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export interface VisualStyleSpec {
  id: VisualStyle;
  name: string;
  tagline: string;
  displayFont: string | undefined;
  timerFont: string | undefined;
  timerWeight: '200' | '300' | '400' | '500' | '600' | '700';
  timerLetterSpacing: number;
  titleWeight: '400' | '500' | '600' | '700';
  heroShape: 'orb' | 'ring' | 'pad';
  heroBorderRadius: number;
  heroBorderWidth: number;
  sectionRadius: number;
  sectionBorderWidth: number;
  navVariant: 'floating-pill' | 'ruled' | 'hairline';
  uppercaseLabels: boolean;
}

export const VISUAL_STYLES: Record<VisualStyle, VisualStyleSpec> = {
  sanctuary: {
    id: 'sanctuary',
    name: 'Sanctuary',
    tagline: 'Soft breathing orb · ultra-light numerals · airy tonal depth',
    displayFont: undefined,
    timerFont: undefined,
    timerWeight: '200',
    timerLetterSpacing: -2,
    titleWeight: '600',
    heroShape: 'orb',
    heroBorderRadius: 999,
    heroBorderWidth: 1,
    sectionRadius: 20,
    sectionBorderWidth: 0,
    navVariant: 'floating-pill',
    uppercaseLabels: false,
  },
  journal: {
    id: 'journal',
    name: 'Warm Journal',
    tagline: 'Editorial serif titles · ink-ringed dial · calm ruled ledger',
    displayFont: SERIF_FONT,
    timerFont: SERIF_FONT,
    timerWeight: '400',
    timerLetterSpacing: -1,
    titleWeight: '500',
    heroShape: 'ring',
    heroBorderRadius: 999,
    heroBorderWidth: 1.5,
    sectionRadius: 4,
    sectionBorderWidth: 0,
    navVariant: 'ruled',
    uppercaseLabels: false,
  },
  precision: {
    id: 'precision',
    name: 'Precision',
    tagline: 'Swiss utility pad · crisp monospace timer · tactile clarity',
    displayFont: undefined,
    timerFont: MONO_FONT,
    timerWeight: '500',
    timerLetterSpacing: -1.5,
    titleWeight: '700',
    heroShape: 'pad',
    heroBorderRadius: 36,
    heroBorderWidth: 1.5,
    sectionRadius: 10,
    sectionBorderWidth: 1,
    navVariant: 'hairline',
    uppercaseLabels: true,
  },
};

export const VISUAL_STYLE_ORDER: VisualStyle[] = ['sanctuary', 'journal', 'precision'];

export function getStyleSpec(style: VisualStyle): VisualStyleSpec {
  return VISUAL_STYLES[style] ?? VISUAL_STYLES.sanctuary;
}
