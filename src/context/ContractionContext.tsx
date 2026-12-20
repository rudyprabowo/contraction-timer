import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, AppStateStatus } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  AppSettings,
  Contraction,
  DEFAULT_SETTINGS,
  Intensity,
  LaborSession,
} from '../types/contraction';
import {
  createNewSession,
  loadPersistedState,
  saveActiveContractionStart,
  saveArchivedSessions,
  saveCurrentSession,
  saveSettings,
} from '../storage/sessionStore';
import { getContractionDurationSec, sortContractionsDesc } from '../utils/contractionMath';
import {
  addOverlayDismissedListener,
  addOverlayToggleListener,
  canDrawOverlays,
  getPendingOverlayToggle,
  isOverlaySupported,
  startOverlay,
  stopOverlay,
  updateOverlay,
} from '../native/floatingOverlay';
import { getPalette, ThemePalette } from '../theme/colors';
import { getStyleSpec, VisualStyleSpec } from '../theme/designSystem';

export const SHORT_TAP_THRESHOLD_SEC = 5;

export interface StopResult {
  contraction: Contraction;
  durationSec: number;
  isTooShort: boolean;
}

interface UndoAction {
  type: 'stop' | 'start' | 'delete';
  contraction?: Contraction;
  previousActiveStart?: number | null;
  expiresAt: number;
}

interface ContractionContextValue {
  hydrated: boolean;
  now: number;
  activeContractionStart: number | null;
  currentSession: LaborSession;
  archivedSessions: LaborSession[];
  settings: AppSettings;
  palette: ThemePalette;
  styleSpec: VisualStyleSpec;
  overlaySupported: boolean;
  overlayPermissionGranted: boolean;
  undoAvailable: boolean;
  undoLabel: string | null;
  lastSavedContraction: Contraction | null;
  startContraction: (timestampOverride?: number) => void;
  stopContraction: (timestampOverride?: number) => StopResult | null;
  undoLastAction: () => void;
  dismissUndo: () => void;
  updateContraction: (
    id: string,
    patch: Partial<Pick<Contraction, 'startedAt' | 'endedAt' | 'intensity' | 'note'>>
  ) => void;
  setLastContractionIntensity: (intensity: Intensity) => void;
  deleteContraction: (id: string) => void;
  setWaterBrokeAt: (timestamp: number | null) => void;
  startNewSession: () => void;
  deleteArchivedSession: (id: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  refreshOverlayPermission: () => Promise<boolean>;
  toggleOverlay: () => Promise<'enabled' | 'disabled' | 'needs_permission' | 'unsupported'>;
}

const ContractionContext = createContext<ContractionContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const ContractionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [activeContractionStart, setActiveContractionStart] = useState<number | null>(null);
  const [currentSession, setCurrentSession] = useState<LaborSession>(() => createNewSession(1));
  const [archivedSessions, setArchivedSessions] = useState<LaborSession[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [overlayPermissionGranted, setOverlayPermissionGranted] = useState(false);
  const [undoAction, setUndoAction] = useState<UndoAction | null>(null);
  const [lastSavedContractionId, setLastSavedContractionId] = useState<string | null>(null);

  const overlaySupported = isOverlaySupported();
  const palette = useMemo(
    () => getPalette(settings.themeMode, settings.visualStyle),
    [settings.themeMode, settings.visualStyle]
  );
  const styleSpec = useMemo(
    () => getStyleSpec(settings.visualStyle),
    [settings.visualStyle]
  );

  const activeRef = useRef<number | null>(activeContractionStart);
  const sessionRef = useRef<LaborSession>(currentSession);
  const settingsRef = useRef<AppSettings>(settings);

  activeRef.current = activeContractionStart;
  sessionRef.current = currentSession;
  settingsRef.current = settings;

  const triggerHaptic = useCallback((kind: 'start' | 'stop' | 'light') => {
    if (!settingsRef.current.hapticsEnabled) {
      return;
    }
    if (kind === 'start') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } else if (kind === 'stop') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      Haptics.selectionAsync().catch(() => {});
    }
  }, []);

  const getLastEndedAtMs = useCallback((session: LaborSession): number => {
    if (session.contractions.length === 0) {
      return 0;
    }
    return Math.max(...session.contractions.map((c) => c.endedAt));
  }, []);

  const refreshOverlayPermission = useCallback(async (): Promise<boolean> => {
    if (!overlaySupported) {
      setOverlayPermissionGranted(false);
      return false;
    }
    const granted = await canDrawOverlays();
    setOverlayPermissionGranted(granted);
    return granted;
  }, [overlaySupported]);

  const syncOverlayState = useCallback(
    async (isActive: boolean, startedAtMs: number | null, session: LaborSession) => {
      if (!overlaySupported || !settingsRef.current.overlayEnabled) {
        return;
      }
      await updateOverlay({
        isActive,
        startedAtMs: startedAtMs ?? 0,
        lastEndedAtMs: getLastEndedAtMs(session),
      });
    },
    [getLastEndedAtMs, overlaySupported]
  );

  const applyStart = useCallback(
    (timestampOverride?: number, withHaptic = true) => {
      if (activeRef.current !== null) {
        return;
      }
      const ts = timestampOverride ?? Date.now();
      setActiveContractionStart(ts);
      setNow(Date.now());
      setLastSavedContractionId(null);
      setUndoAction({
        type: 'start',
        previousActiveStart: null,
        expiresAt: Date.now() + 5000,
      });
      if (withHaptic) {
        triggerHaptic('start');
      }
      saveActiveContractionStart(ts).catch(() => {});
      syncOverlayState(true, ts, sessionRef.current).catch(() => {});
    },
    [syncOverlayState, triggerHaptic]
  );

  const applyStop = useCallback(
    (timestampOverride?: number, withHaptic = true): StopResult | null => {
      const startedAt = activeRef.current;
      if (startedAt === null) {
        return null;
      }
      const endedAt = Math.max(startedAt, timestampOverride ?? Date.now());
      const durationSec = getContractionDurationSec(startedAt, endedAt);
      const contraction: Contraction = {
        id: makeId('c'),
        startedAt,
        endedAt,
      };
      const nextSession: LaborSession = {
        ...sessionRef.current,
        contractions: [...sessionRef.current.contractions, contraction],
      };

      setActiveContractionStart(null);
      setCurrentSession(nextSession);
      setNow(Date.now());
      setLastSavedContractionId(contraction.id);
      setUndoAction({
        type: 'stop',
        contraction,
        previousActiveStart: startedAt,
        expiresAt: Date.now() + 6000,
      });
      if (withHaptic) {
        triggerHaptic('stop');
      }

      saveActiveContractionStart(null).catch(() => {});
      saveCurrentSession(nextSession).catch(() => {});
      syncOverlayState(false, null, nextSession).catch(() => {});

      return {
        contraction,
        durationSec,
        isTooShort: durationSec < SHORT_TAP_THRESHOLD_SEC,
      };
    },
    [syncOverlayState, triggerHaptic]
  );

  // Hydrate persisted state on mount
  useEffect(() => {
    let cancelled = false;
    loadPersistedState()
      .then(async (state) => {
        if (cancelled) {
          return;
        }
        setActiveContractionStart(state.activeContractionStart);
        setCurrentSession(state.currentSession);
        setArchivedSessions(state.archivedSessions);
        setSettings(state.settings);
        setHydrated(true);

        if (overlaySupported) {
          const granted = await canDrawOverlays();
          if (!cancelled) {
            setOverlayPermissionGranted(granted);
            if (state.settings.overlayEnabled && granted) {
              await startOverlay({
                isActive: state.activeContractionStart !== null,
                startedAtMs: state.activeContractionStart ?? 0,
                lastEndedAtMs: getLastEndedAtMs(state.currentSession),
              });
            }
          }
          const pending = await getPendingOverlayToggle();
          if (!cancelled && pending) {
            if (pending.action === 'start' && state.activeContractionStart === null) {
              applyStart(pending.timestampMs, false);
            } else if (pending.action === 'stop' && state.activeContractionStart !== null) {
              applyStop(pending.timestampMs, false);
            }
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHydrated(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [applyStart, applyStop, getLastEndedAtMs, overlaySupported]);

  // Listen to native floating overlay toggle events
  useEffect(() => {
    if (!overlaySupported) {
      return;
    }
    const unsubToggle = addOverlayToggleListener((event) => {
      if (event.action === 'start') {
        applyStart(event.timestampMs, false);
      } else {
        applyStop(event.timestampMs, false);
      }
    });
    const unsubDismiss = addOverlayDismissedListener(() => {
      setSettings((prev) => {
        const next = { ...prev, overlayEnabled: false };
        saveSettings(next).catch(() => {});
        return next;
      });
    });
    return () => {
      unsubToggle();
      unsubDismiss();
    };
  }, [applyStart, applyStop, overlaySupported]);

  // Ticker: 250ms while active for crisp updates, 1000ms while resting
  useEffect(() => {
    const intervalMs = activeContractionStart !== null ? 250 : 1000;
    const timer = setInterval(() => {
      const currentNow = Date.now();
      setNow(currentNow);
      setUndoAction((prev) => (prev && prev.expiresAt <= currentNow ? null : prev));
    }, intervalMs);
    return () => clearInterval(timer);
  }, [activeContractionStart]);

  // Immediately refresh clock & overlay permission when returning from background/lock
  useEffect(() => {
    const handleAppState = (state: AppStateStatus) => {
      if (state === 'active') {
        setNow(Date.now());
        if (overlaySupported) {
          refreshOverlayPermission().catch(() => {});
          getPendingOverlayToggle()
            .then((pending) => {
              if (!pending) {
                return;
              }
              if (pending.action === 'start' && activeRef.current === null) {
                applyStart(pending.timestampMs, false);
              } else if (pending.action === 'stop' && activeRef.current !== null) {
                applyStop(pending.timestampMs, false);
              }
            })
            .catch(() => {});
        }
      }
    };
    const sub = AppState.addEventListener('change', handleAppState);
    return () => sub.remove();
  }, [applyStart, applyStop, overlaySupported, refreshOverlayPermission]);

  const startContraction = useCallback(
    (timestampOverride?: number) => {
      applyStart(timestampOverride, true);
    },
    [applyStart]
  );

  const stopContraction = useCallback(
    (timestampOverride?: number) => {
      return applyStop(timestampOverride, true);
    },
    [applyStop]
  );

  const undoLastAction = useCallback(() => {
    if (!undoAction) {
      return;
    }
    triggerHaptic('light');
    if (undoAction.type === 'start') {
      setActiveContractionStart(null);
      saveActiveContractionStart(null).catch(() => {});
      syncOverlayState(false, null, sessionRef.current).catch(() => {});
    } else if (undoAction.type === 'stop' && undoAction.contraction) {
      const nextSession: LaborSession = {
        ...sessionRef.current,
        contractions: sessionRef.current.contractions.filter(
          (c) => c.id !== undoAction.contraction?.id
        ),
      };
      const restoreStart = undoAction.previousActiveStart ?? undoAction.contraction.startedAt;
      setCurrentSession(nextSession);
      setActiveContractionStart(restoreStart);
      setLastSavedContractionId(null);
      saveCurrentSession(nextSession).catch(() => {});
      saveActiveContractionStart(restoreStart).catch(() => {});
      syncOverlayState(true, restoreStart, nextSession).catch(() => {});
    } else if (undoAction.type === 'delete' && undoAction.contraction) {
      const restored = undoAction.contraction;
      const nextSession: LaborSession = {
        ...sessionRef.current,
        contractions: [...sessionRef.current.contractions, restored],
      };
      setCurrentSession(nextSession);
      saveCurrentSession(nextSession).catch(() => {});
      syncOverlayState(
        activeRef.current !== null,
        activeRef.current,
        nextSession
      ).catch(() => {});
    }
    setUndoAction(null);
  }, [syncOverlayState, triggerHaptic, undoAction]);

  const dismissUndo = useCallback(() => {
    setUndoAction(null);
  }, []);

  const updateContraction = useCallback(
    (
      id: string,
      patch: Partial<Pick<Contraction, 'startedAt' | 'endedAt' | 'intensity' | 'note'>>
    ) => {
      const nextSession: LaborSession = {
        ...sessionRef.current,
        contractions: sessionRef.current.contractions.map((c) => {
          if (c.id !== id) {
            return c;
          }
          const startedAt = patch.startedAt ?? c.startedAt;
          const endedAt = Math.max(startedAt, patch.endedAt ?? c.endedAt);
          return { ...c, ...patch, startedAt, endedAt };
        }),
      };
      setCurrentSession(nextSession);
      saveCurrentSession(nextSession).catch(() => {});
      syncOverlayState(activeRef.current !== null, activeRef.current, nextSession).catch(() => {});
    },
    [syncOverlayState]
  );

  const setLastContractionIntensity = useCallback(
    (intensity: Intensity) => {
      if (!lastSavedContractionId) {
        return;
      }
      triggerHaptic('light');
      updateContraction(lastSavedContractionId, { intensity });
    },
    [lastSavedContractionId, triggerHaptic, updateContraction]
  );

  const deleteContraction = useCallback(
    (id: string) => {
      const target = sessionRef.current.contractions.find((c) => c.id === id);
      const nextSession: LaborSession = {
        ...sessionRef.current,
        contractions: sessionRef.current.contractions.filter((c) => c.id !== id),
      };
      setCurrentSession(nextSession);
      if (lastSavedContractionId === id) {
        setLastSavedContractionId(null);
      }
      if (target) {
        setUndoAction({
          type: 'delete',
          contraction: target,
          expiresAt: Date.now() + 6000,
        });
      }
      saveCurrentSession(nextSession).catch(() => {});
      syncOverlayState(activeRef.current !== null, activeRef.current, nextSession).catch(() => {});
    },
    [lastSavedContractionId, syncOverlayState]
  );

  const setWaterBrokeAt = useCallback((timestamp: number | null) => {
    const nextSession: LaborSession = {
      ...sessionRef.current,
      waterBrokeAt: timestamp,
    };
    setCurrentSession(nextSession);
    saveCurrentSession(nextSession).catch(() => {});
  }, []);

  const startNewSession = useCallback(() => {
    const current = sessionRef.current;
    const nextArchived =
      current.contractions.length > 0 || current.waterBrokeAt
        ? [{ ...current, endedAt: Date.now() }, ...archivedSessions]
        : archivedSessions;
    const nextSession = createNewSession(nextArchived.length + 1);

    setActiveContractionStart(null);
    setLastSavedContractionId(null);
    setUndoAction(null);
    setArchivedSessions(nextArchived);
    setCurrentSession(nextSession);

    saveActiveContractionStart(null).catch(() => {});
    saveArchivedSessions(nextArchived).catch(() => {});
    saveCurrentSession(nextSession).catch(() => {});
    syncOverlayState(false, null, nextSession).catch(() => {});
  }, [archivedSessions, syncOverlayState]);

  const deleteArchivedSession = useCallback(
    (id: string) => {
      const next = archivedSessions.filter((s) => s.id !== id);
      setArchivedSessions(next);
      saveArchivedSessions(next).catch(() => {});
    },
    [archivedSessions]
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        ...patch,
        careContact: patch.careContact
          ? { ...prev.careContact, ...patch.careContact }
          : prev.careContact,
        patternRule: patch.patternRule ? { ...patch.patternRule } : prev.patternRule,
      };
      saveSettings(next).catch(() => {});
      return next;
    });
  }, []);

  const toggleOverlay = useCallback(async (): Promise<
    'enabled' | 'disabled' | 'needs_permission' | 'unsupported'
  > => {
    if (!overlaySupported) {
      return 'unsupported';
    }
    if (settingsRef.current.overlayEnabled) {
      await stopOverlay();
      updateSettings({ overlayEnabled: false });
      return 'disabled';
    }
    const granted = await canDrawOverlays();
    setOverlayPermissionGranted(granted);
    if (!granted) {
      return 'needs_permission';
    }
    const started = await startOverlay({
      isActive: activeRef.current !== null,
      startedAtMs: activeRef.current ?? 0,
      lastEndedAtMs: getLastEndedAtMs(sessionRef.current),
    });
    if (started) {
      updateSettings({ overlayEnabled: true });
      return 'enabled';
    }
    return 'unsupported';
  }, [getLastEndedAtMs, overlaySupported, updateSettings]);

  const lastSavedContraction = useMemo(() => {
    if (!lastSavedContractionId) {
      return null;
    }
    return (
      currentSession.contractions.find((c) => c.id === lastSavedContractionId) ??
      sortContractionsDesc(currentSession.contractions)[0] ??
      null
    );
  }, [currentSession.contractions, lastSavedContractionId]);

  const undoLabel = useMemo(() => {
    if (!undoAction) {
      return null;
    }
    if (undoAction.type === 'start') {
      return 'Timer started';
    }
    if (undoAction.type === 'stop') {
      return 'Contraction saved';
    }
    return 'Contraction deleted';
  }, [undoAction]);

  const value = useMemo<ContractionContextValue>(
    () => ({
      hydrated,
      now,
      activeContractionStart,
      currentSession,
      archivedSessions,
      settings,
      palette,
      styleSpec,
      overlaySupported,
      overlayPermissionGranted,
      undoAvailable: undoAction !== null,
      undoLabel,
      lastSavedContraction,
      startContraction,
      stopContraction,
      undoLastAction,
      dismissUndo,
      updateContraction,
      setLastContractionIntensity,
      deleteContraction,
      setWaterBrokeAt,
      startNewSession,
      deleteArchivedSession,
      updateSettings,
      refreshOverlayPermission,
      toggleOverlay,
    }),
    [
      activeContractionStart,
      archivedSessions,
      currentSession,
      deleteArchivedSession,
      deleteContraction,
      dismissUndo,
      hydrated,
      lastSavedContraction,
      now,
      overlayPermissionGranted,
      overlaySupported,
      palette,
      styleSpec,
      refreshOverlayPermission,
      setLastContractionIntensity,
      setWaterBrokeAt,
      settings,
      startContraction,
      startNewSession,
      stopContraction,
      toggleOverlay,
      undoAction,
      undoLabel,
      undoLastAction,
      updateContraction,
      updateSettings,
    ]
  );

  return <ContractionContext.Provider value={value}>{children}</ContractionContext.Provider>;
};

export function useContractions(): ContractionContextValue {
  const ctx = useContext(ContractionContext);
  if (!ctx) {
    throw new Error('useContractions must be used inside ContractionProvider');
  }
  return ctx;
}
