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
  AuthUser,
  Contraction,
  DEFAULT_SETTINGS,
  Intensity,
  LaborSession,
  PartnerMember,
  PartnerRoom,
  SyncStatus,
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
import { isSupabaseConfigured } from '../services/supabase';
import {
  createPartnerRoom as createPartnerRoomRemote,
  ensurePartnerSession,
  fetchRoomSnapshot,
  findExistingUserRoom,
  getCurrentAuthUser,
  joinPartnerRoom as joinPartnerRoomRemote,
  leavePartnerRoom as leavePartnerRoomRemote,
  regeneratePartnerRoomCode as regeneratePartnerRoomCodeRemote,
  removePartnerMember as removePartnerMemberRemote,
  RoomSnapshot,
  signInWithGoogle as signInWithGoogleRemote,
  signOutGoogle as signOutGoogleRemote,
  subscribeToAuthChanges,
  subscribeToRoom,
  syncClearActiveContraction,
  syncDeleteContraction,
  syncResetRoomSession,
  syncStartContraction,
  syncStopContraction,
  syncUpsertContraction,
  syncWaterBroke,
} from '../services/partnerSync';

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
  activeStartedByName: string | null;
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
  // Partner sync state
  supabaseConfigured: boolean;
  authUser: AuthUser | null;
  authLoading: boolean;
  partnerRoom: PartnerRoom | null;
  roomMembers: PartnerMember[];
  syncStatus: SyncStatus;
  partnerNotice: string | null;
  clearPartnerNotice: () => void;
  // Timer actions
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
  // Partner sync actions
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  createPartnerRoom: () => Promise<PartnerRoom>;
  joinPartnerRoom: (code: string) => Promise<PartnerRoom>;
  leavePartnerRoom: () => Promise<void>;
  removePartnerMember: (targetUserId: string) => Promise<void>;
  regeneratePartnerRoomCode: () => Promise<PartnerRoom>;
}

const ContractionContext = createContext<ContractionContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const ContractionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [activeContractionStart, setActiveContractionStart] = useState<number | null>(null);
  const [activeStartedByName, setActiveStartedByName] = useState<string | null>(null);
  const [currentSession, setCurrentSession] = useState<LaborSession>(() => createNewSession(1));
  const [archivedSessions, setArchivedSessions] = useState<LaborSession[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [overlayPermissionGranted, setOverlayPermissionGranted] = useState(false);
  const [undoAction, setUndoAction] = useState<UndoAction | null>(null);
  const [lastSavedContractionId, setLastSavedContractionId] = useState<string | null>(null);

  const supabaseConfigured = isSupabaseConfigured();
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [partnerRoom, setPartnerRoom] = useState<PartnerRoom | null>(null);
  const [roomMembers, setRoomMembers] = useState<PartnerMember[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('offline');
  const [partnerNotice, setPartnerNotice] = useState<string | null>(null);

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
  const roomRef = useRef<PartnerRoom | null>(partnerRoom);
  const authUserRef = useRef<AuthUser | null>(authUser);

  activeRef.current = activeContractionStart;
  sessionRef.current = currentSession;
  settingsRef.current = settings;
  roomRef.current = partnerRoom;
  authUserRef.current = authUser;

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

  const applyRoomSnapshot = useCallback(
    (snapshot: RoomSnapshot) => {
      const { room, members, contractions } = snapshot;
      setPartnerRoom(room);
      setRoomMembers(members);
      setActiveContractionStart(room.activeContractionStart);
      setActiveStartedByName(room.activeStartedByName);

      const nextSession: LaborSession = {
        ...sessionRef.current,
        name: room.sessionName || sessionRef.current.name,
        waterBrokeAt: room.waterBrokeAt,
        contractions,
      };
      setCurrentSession(nextSession);

      saveActiveContractionStart(room.activeContractionStart).catch(() => {});
      saveCurrentSession(nextSession).catch(() => {});
      syncOverlayState(
        room.activeContractionStart !== null,
        room.activeContractionStart,
        nextSession
      ).catch(() => {});
    },
    [syncOverlayState]
  );

  const applyStart = useCallback(
    (timestampOverride?: number, withHaptic = true) => {
      if (activeRef.current !== null) {
        return;
      }
      const ts = timestampOverride ?? Date.now();
      const startedBy = authUserRef.current?.displayName ?? null;
      setActiveContractionStart(ts);
      setActiveStartedByName(startedBy);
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

      const room = roomRef.current;
      if (room && authUserRef.current) {
        syncStartContraction(room.id, ts, authUserRef.current.displayName).catch(() => {});
      }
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
        loggedByName: authUserRef.current?.displayName,
      };
      const nextSession: LaborSession = {
        ...sessionRef.current,
        contractions: [...sessionRef.current.contractions, contraction],
      };

      setActiveContractionStart(null);
      setActiveStartedByName(null);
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

      const room = roomRef.current;
      if (room) {
        syncStopContraction(room.id, contraction).catch(() => {});
      }

      return {
        contraction,
        durationSec,
        isTooShort: durationSec < SHORT_TAP_THRESHOLD_SEC,
      };
    },
    [syncOverlayState, triggerHaptic]
  );

  // Hydrate local persisted state on mount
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

  // Restore Supabase Auth session & auto-load linked partner room
  useEffect(() => {
    if (!supabaseConfigured || !hydrated) {
      return;
    }
    let cancelled = false;
    getCurrentAuthUser()
      .then(async (user) => {
        if (cancelled) return;
        setAuthUser(user);
        if (user) {
          const existing = await findExistingUserRoom(user.id);
          if (!cancelled && existing) {
            applyRoomSnapshot(existing);
          }
        }
      })
      .catch(() => {});

    const unsub = subscribeToAuthChanges(async (user) => {
      if (cancelled) return;
      setAuthUser(user);
      if (!user) {
        setPartnerRoom(null);
        setRoomMembers([]);
        setSyncStatus('offline');
      } else {
        const existing = await findExistingUserRoom(user.id);
        if (!cancelled && existing) {
          applyRoomSnapshot(existing);
        }
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [applyRoomSnapshot, hydrated, supabaseConfigured]);

  // Subscribe to real-time updates for the active partner room
  useEffect(() => {
    if (!partnerRoom?.id || !supabaseConfigured) {
      setSyncStatus('offline');
      return;
    }
    const unsub = subscribeToRoom(partnerRoom.id, {
      onRoomUpdate: (room) => {
        setPartnerRoom(room);
        setActiveContractionStart(room.activeContractionStart);
        setActiveStartedByName(room.activeStartedByName);
        setCurrentSession((prev) => {
          const next: LaborSession = {
            ...prev,
            name: room.sessionName || prev.name,
            waterBrokeAt: room.waterBrokeAt,
          };
          saveCurrentSession(next).catch(() => {});
          syncOverlayState(
            room.activeContractionStart !== null,
            room.activeContractionStart,
            next
          ).catch(() => {});
          return next;
        });
        saveActiveContractionStart(room.activeContractionStart).catch(() => {});
      },
      onContractionUpsert: (contraction) => {
        setCurrentSession((prev) => {
          const exists = prev.contractions.some((c) => c.id === contraction.id);
          const nextContractions = exists
            ? prev.contractions.map((c) => (c.id === contraction.id ? contraction : c))
            : [...prev.contractions, contraction];
          const next: LaborSession = { ...prev, contractions: nextContractions };
          saveCurrentSession(next).catch(() => {});
          syncOverlayState(activeRef.current !== null, activeRef.current, next).catch(() => {});
          return next;
        });
      },
      onContractionDelete: (id) => {
        setCurrentSession((prev) => {
          const next: LaborSession = {
            ...prev,
            contractions: prev.contractions.filter((c) => c.id !== id),
          };
          saveCurrentSession(next).catch(() => {});
          syncOverlayState(activeRef.current !== null, activeRef.current, next).catch(() => {});
          return next;
        });
      },
      onMembersChanged: (members) => {
        const currentUserId = authUserRef.current?.id;
        if (currentUserId && !members.some((m) => m.userId === currentUserId)) {
          // Owner removed this device from the shared room; stop syncing immediately & keep local copy.
          setPartnerRoom(null);
          setRoomMembers([]);
          setSyncStatus('offline');
          setActiveStartedByName(null);
          setPartnerNotice('Disconnected from the shared room. Your local log was kept on this phone.');
          return;
        }
        setRoomMembers(members);
      },
      onStatusChange: (status) => {
        setSyncStatus(status);
      },
    });
    return () => {
      unsub();
    };
  }, [partnerRoom?.id, supabaseConfigured, syncOverlayState]);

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

  // Immediately refresh clock, overlay permission & room snapshot on foreground resume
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
        if (roomRef.current?.id && supabaseConfigured) {
          fetchRoomSnapshot(roomRef.current.id)
            .then((snap) => {
              if (snap) {
                applyRoomSnapshot(snap);
              }
            })
            .catch(() => {});
        }
      }
    };
    const sub = AppState.addEventListener('change', handleAppState);
    return () => sub.remove();
  }, [applyRoomSnapshot, applyStart, applyStop, overlaySupported, refreshOverlayPermission, supabaseConfigured]);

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
    const room = roomRef.current;

    if (undoAction.type === 'start') {
      setActiveContractionStart(null);
      setActiveStartedByName(null);
      saveActiveContractionStart(null).catch(() => {});
      syncOverlayState(false, null, sessionRef.current).catch(() => {});
      if (room) {
        syncClearActiveContraction(room.id).catch(() => {});
      }
    } else if (undoAction.type === 'stop' && undoAction.contraction) {
      const targetId = undoAction.contraction.id;
      const nextSession: LaborSession = {
        ...sessionRef.current,
        contractions: sessionRef.current.contractions.filter((c) => c.id !== targetId),
      };
      const restoreStart = undoAction.previousActiveStart ?? undoAction.contraction.startedAt;
      const startedBy = authUserRef.current?.displayName ?? null;
      setCurrentSession(nextSession);
      setActiveContractionStart(restoreStart);
      setActiveStartedByName(startedBy);
      setLastSavedContractionId(null);
      saveCurrentSession(nextSession).catch(() => {});
      saveActiveContractionStart(restoreStart).catch(() => {});
      syncOverlayState(true, restoreStart, nextSession).catch(() => {});
      if (room) {
        syncDeleteContraction(room.id, targetId).catch(() => {});
        syncStartContraction(room.id, restoreStart, startedBy ?? 'Partner').catch(() => {});
      }
    } else if (undoAction.type === 'delete' && undoAction.contraction) {
      const restored = undoAction.contraction;
      const nextSession: LaborSession = {
        ...sessionRef.current,
        contractions: [...sessionRef.current.contractions, restored],
      };
      setCurrentSession(nextSession);
      saveCurrentSession(nextSession).catch(() => {});
      syncOverlayState(activeRef.current !== null, activeRef.current, nextSession).catch(() => {});
      if (room) {
        syncUpsertContraction(room.id, restored).catch(() => {});
      }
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
      let updatedItem: Contraction | null = null;
      const nextSession: LaborSession = {
        ...sessionRef.current,
        contractions: sessionRef.current.contractions.map((c) => {
          if (c.id !== id) {
            return c;
          }
          const startedAt = patch.startedAt ?? c.startedAt;
          const endedAt = Math.max(startedAt, patch.endedAt ?? c.endedAt);
          updatedItem = { ...c, ...patch, startedAt, endedAt };
          return updatedItem;
        }),
      };
      setCurrentSession(nextSession);
      saveCurrentSession(nextSession).catch(() => {});
      syncOverlayState(activeRef.current !== null, activeRef.current, nextSession).catch(() => {});

      const room = roomRef.current;
      if (room && updatedItem) {
        syncUpsertContraction(room.id, updatedItem).catch(() => {});
      }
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

      const room = roomRef.current;
      if (room) {
        syncDeleteContraction(room.id, id).catch(() => {});
      }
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
    const room = roomRef.current;
    if (room) {
      syncWaterBroke(room.id, timestamp).catch(() => {});
    }
  }, []);

  const startNewSession = useCallback(() => {
    const current = sessionRef.current;
    const nextArchived =
      current.contractions.length > 0 || current.waterBrokeAt
        ? [{ ...current, endedAt: Date.now() }, ...archivedSessions]
        : archivedSessions;
    const nextSession = createNewSession(nextArchived.length + 1);

    setActiveContractionStart(null);
    setActiveStartedByName(null);
    setLastSavedContractionId(null);
    setUndoAction(null);
    setArchivedSessions(nextArchived);
    setCurrentSession(nextSession);

    saveActiveContractionStart(null).catch(() => {});
    saveArchivedSessions(nextArchived).catch(() => {});
    saveCurrentSession(nextSession).catch(() => {});
    syncOverlayState(false, null, nextSession).catch(() => {});

    const room = roomRef.current;
    if (room) {
      syncResetRoomSession(room.id, nextSession.name).catch(() => {});
    }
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

  // Partner sync actions
  const signInWithGoogle = useCallback(async () => {
    setAuthLoading(true);
    try {
      const user = await signInWithGoogleRemote();
      setAuthUser(user);
      const existing = await findExistingUserRoom(user.id);
      if (existing) {
        applyRoomSnapshot(existing);
      }
    } finally {
      setAuthLoading(false);
    }
  }, [applyRoomSnapshot]);

  const signOut = useCallback(async () => {
    setAuthLoading(true);
    try {
      await signOutGoogleRemote();
      setAuthUser(null);
      setPartnerRoom(null);
      setRoomMembers([]);
      setSyncStatus('offline');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const createPartnerRoom = useCallback(async (): Promise<PartnerRoom> => {
    setAuthLoading(true);
    setPartnerNotice(null);
    try {
      const user = await ensurePartnerSession(settingsRef.current.displayName);
      setAuthUser(user);
      const snap = await createPartnerRoomRemote(user, {
        activeContractionStart: activeRef.current,
        waterBrokeAt: sessionRef.current.waterBrokeAt ?? null,
        sessionName: sessionRef.current.name,
        contractions: sessionRef.current.contractions,
      });
      applyRoomSnapshot(snap);
      return snap.room;
    } finally {
      setAuthLoading(false);
    }
  }, [applyRoomSnapshot]);

  const joinPartnerRoom = useCallback(
    async (code: string): Promise<PartnerRoom> => {
      setAuthLoading(true);
      setPartnerNotice(null);
      try {
        const user = await ensurePartnerSession(settingsRef.current.displayName);
        setAuthUser(user);
        const snap = await joinPartnerRoomRemote(user, code);
        applyRoomSnapshot(snap);
        return snap.room;
      } finally {
        setAuthLoading(false);
      }
    },
    [applyRoomSnapshot]
  );

  const leavePartnerRoom = useCallback(async () => {
    const room = roomRef.current;
    const user = authUserRef.current;
    if (room && user) {
      await leavePartnerRoomRemote(room.id, user.id).catch(() => {});
    }
    setPartnerRoom(null);
    setRoomMembers([]);
    setSyncStatus('offline');
    setPartnerNotice('Left the shared room. Your local log was kept on this phone.');
  }, []);

  const removePartnerMember = useCallback(async (targetUserId: string) => {
    const room = roomRef.current;
    if (!room) {
      return;
    }
    setAuthLoading(true);
    try {
      await removePartnerMemberRemote(room.id, targetUserId);
      setRoomMembers((prev) => prev.filter((m) => m.userId !== targetUserId));
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const regeneratePartnerRoomCode = useCallback(async (): Promise<PartnerRoom> => {
    const room = roomRef.current;
    if (!room) {
      throw new Error('No active shared room.');
    }
    setAuthLoading(true);
    try {
      const updated = await regeneratePartnerRoomCodeRemote(room.id);
      setPartnerRoom(updated);
      return updated;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const clearPartnerNotice = useCallback(() => {
    setPartnerNotice(null);
  }, []);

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
      activeStartedByName,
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
      supabaseConfigured,
      authUser,
      authLoading,
      partnerRoom,
      roomMembers,
      syncStatus,
      partnerNotice,
      clearPartnerNotice,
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
      signInWithGoogle,
      signOut,
      createPartnerRoom,
      joinPartnerRoom,
      leavePartnerRoom,
      removePartnerMember,
      regeneratePartnerRoomCode,
    }),
    [
      activeContractionStart,
      activeStartedByName,
      archivedSessions,
      authLoading,
      authUser,
      clearPartnerNotice,
      createPartnerRoom,
      currentSession,
      deleteArchivedSession,
      deleteContraction,
      dismissUndo,
      hydrated,
      joinPartnerRoom,
      lastSavedContraction,
      leavePartnerRoom,
      now,
      overlayPermissionGranted,
      overlaySupported,
      palette,
      partnerNotice,
      partnerRoom,
      refreshOverlayPermission,
      regeneratePartnerRoomCode,
      removePartnerMember,
      roomMembers,
      setLastContractionIntensity,
      setWaterBrokeAt,
      settings,
      signInWithGoogle,
      signOut,
      startContraction,
      startNewSession,
      stopContraction,
      styleSpec,
      supabaseConfigured,
      syncStatus,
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
