export type Intensity = 'mild' | 'moderate' | 'strong';

export interface Contraction {
  id: string;
  startedAt: number;
  endedAt: number;
  intensity?: Intensity;
  note?: string;
  loggedByName?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  isAnonymous?: boolean;
}

export interface PartnerMember {
  roomId: string;
  userId: string;
  displayName: string;
  email: string;
  role: 'owner' | 'partner';
  joinedAt: string;
}

export interface PartnerRoom {
  id: string;
  inviteCode: string;
  createdBy: string;
  activeContractionStart: number | null;
  activeStartedByName: string | null;
  waterBrokeAt: number | null;
  sessionName: string;
  updatedAt: string;
}

export type SyncStatus = 'offline' | 'connecting' | 'synced' | 'error';

export interface LaborSession {
  id: string;
  name: string;
  createdAt: number;
  endedAt?: number;
  waterBrokeAt?: number | null;
  contractions: Contraction[];
}

export type PatternRuleId = '5-1-1' | '4-1-1' | '3-1-1' | 'custom';

export interface PatternRule {
  id: PatternRuleId;
  label: string;
  intervalMinutes: number;
  durationSeconds: number;
  windowMinutes: number;
}

export interface CareContact {
  providerName: string;
  providerPhone: string;
  emergencyLabel: string;
  emergencyPhone: string;
}

export type ThemeMode = 'dark' | 'light';

export type VisualStyle = 'sanctuary' | 'journal' | 'precision';

export interface AppSettings {
  themeMode: ThemeMode;
  visualStyle: VisualStyle;
  displayName: string;
  patternRule: PatternRule;
  keepAwake: boolean;
  hapticsEnabled: boolean;
  overlayEnabled: boolean;
  careContact: CareContact;
}

export interface RollingStats {
  count: number;
  avgDurationSec: number | null;
  avgIntervalSec: number | null;
  contractionsInWindow: Contraction[];
}

export type PatternStatus = 'idle' | 'tracking' | 'approaching' | 'reached';

export interface PatternEvaluation {
  status: PatternStatus;
  spanMinutes: number;
  count: number;
  avgIntervalSec: number | null;
  avgDurationSec: number | null;
  intervalMet: boolean;
  durationMet: boolean;
  spanMet: boolean;
  summaryText: string;
}

export const PATTERN_PRESETS: Record<Exclude<PatternRuleId, 'custom'>, PatternRule> = {
  '5-1-1': {
    id: '5-1-1',
    label: '5-1-1',
    intervalMinutes: 5,
    durationSeconds: 60,
    windowMinutes: 60,
  },
  '4-1-1': {
    id: '4-1-1',
    label: '4-1-1',
    intervalMinutes: 4,
    durationSeconds: 60,
    windowMinutes: 60,
  },
  '3-1-1': {
    id: '3-1-1',
    label: '3-1-1',
    intervalMinutes: 3,
    durationSeconds: 60,
    windowMinutes: 60,
  },
};

export const DEFAULT_CARE_CONTACT: CareContact = {
  providerName: 'OB / Midwife / Triage',
  providerPhone: '',
  emergencyLabel: 'Emergency',
  emergencyPhone: '911',
};

export const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'dark',
  visualStyle: 'sanctuary',
  displayName: 'Parent',
  patternRule: PATTERN_PRESETS['5-1-1'],
  keepAwake: true,
  hapticsEnabled: true,
  overlayEnabled: false,
  careContact: DEFAULT_CARE_CONTACT,
};
