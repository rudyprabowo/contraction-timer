import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AppSettings,
  DEFAULT_CARE_CONTACT,
  DEFAULT_SETTINGS,
  LaborSession,
  PATTERN_PRESETS,
} from '../types/contraction';

const KEYS = {
  activeContractionStart: '@ct/activeContractionStart',
  currentSession: '@ct/currentSession',
  archivedSessions: '@ct/archivedSessions',
  settings: '@ct/settings',
};

export interface PersistedState {
  activeContractionStart: number | null;
  currentSession: LaborSession;
  archivedSessions: LaborSession[];
  settings: AppSettings;
}

export function createNewSession(sessionNumber = 1): LaborSession {
  const now = Date.now();
  const dateLabel = new Date(now).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  return {
    id: `session-${now}-${Math.random().toString(36).slice(2, 7)}`,
    name: `Session ${sessionNumber} · ${dateLabel}`,
    createdAt: now,
    waterBrokeAt: null,
    contractions: [],
  };
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) {
    return fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function loadPersistedState(): Promise<PersistedState> {
  const entries = await AsyncStorage.multiGet([
    KEYS.activeContractionStart,
    KEYS.currentSession,
    KEYS.archivedSessions,
    KEYS.settings,
  ]);
  const map = new Map(entries);

  const rawActive = map.get(KEYS.activeContractionStart);
  const parsedActive = rawActive ? Number(rawActive) : null;
  const activeContractionStart =
    parsedActive !== null && Number.isFinite(parsedActive) && parsedActive > 0
      ? parsedActive
      : null;

  const currentSession = safeParse<LaborSession>(
    map.get(KEYS.currentSession) ?? null,
    createNewSession(1)
  );
  if (!Array.isArray(currentSession.contractions)) {
    currentSession.contractions = [];
  }

  const archivedSessions = safeParse<LaborSession[]>(
    map.get(KEYS.archivedSessions) ?? null,
    []
  );

  const loadedSettings = safeParse<Partial<AppSettings>>(
    map.get(KEYS.settings) ?? null,
    {}
  );

  const settings: AppSettings = {
    themeMode: loadedSettings.themeMode === 'light' ? 'light' : 'dark',
    visualStyle:
      loadedSettings.visualStyle === 'journal' ||
      loadedSettings.visualStyle === 'precision' ||
      loadedSettings.visualStyle === 'sanctuary'
        ? loadedSettings.visualStyle
        : DEFAULT_SETTINGS.visualStyle,
    displayName:
      typeof loadedSettings.displayName === 'string' && loadedSettings.displayName.trim().length > 0
        ? loadedSettings.displayName.trim()
        : DEFAULT_SETTINGS.displayName,
    patternRule: loadedSettings.patternRule?.intervalMinutes
      ? loadedSettings.patternRule
      : PATTERN_PRESETS['5-1-1'],
    keepAwake:
      typeof loadedSettings.keepAwake === 'boolean'
        ? loadedSettings.keepAwake
        : DEFAULT_SETTINGS.keepAwake,
    hapticsEnabled:
      typeof loadedSettings.hapticsEnabled === 'boolean'
        ? loadedSettings.hapticsEnabled
        : DEFAULT_SETTINGS.hapticsEnabled,
    overlayEnabled:
      typeof loadedSettings.overlayEnabled === 'boolean'
        ? loadedSettings.overlayEnabled
        : DEFAULT_SETTINGS.overlayEnabled,
    careContact: {
      providerName:
        loadedSettings.careContact?.providerName ?? DEFAULT_CARE_CONTACT.providerName,
      providerPhone:
        loadedSettings.careContact?.providerPhone ?? DEFAULT_CARE_CONTACT.providerPhone,
      emergencyLabel:
        loadedSettings.careContact?.emergencyLabel ?? DEFAULT_CARE_CONTACT.emergencyLabel,
      emergencyPhone:
        loadedSettings.careContact?.emergencyPhone ?? DEFAULT_CARE_CONTACT.emergencyPhone,
    },
  };

  return {
    activeContractionStart,
    currentSession,
    archivedSessions: Array.isArray(archivedSessions) ? archivedSessions : [],
    settings,
  };
}

export async function saveActiveContractionStart(timestamp: number | null): Promise<void> {
  if (timestamp === null) {
    await AsyncStorage.removeItem(KEYS.activeContractionStart);
  } else {
    await AsyncStorage.setItem(KEYS.activeContractionStart, String(timestamp));
  }
}

export async function saveCurrentSession(session: LaborSession): Promise<void> {
  await AsyncStorage.setItem(KEYS.currentSession, JSON.stringify(session));
}

export async function saveArchivedSessions(sessions: LaborSession[]): Promise<void> {
  await AsyncStorage.setItem(KEYS.archivedSessions, JSON.stringify(sessions));
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await AsyncStorage.setItem(KEYS.settings, JSON.stringify(settings));
}
