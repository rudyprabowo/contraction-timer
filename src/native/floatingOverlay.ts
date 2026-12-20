import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export interface OverlayTimerState {
  isActive: boolean;
  startedAtMs: number;
  lastEndedAtMs: number;
}

export interface OverlayToggleEvent {
  action: 'start' | 'stop';
  timestampMs: number;
}

interface FloatingOverlayNativeModule {
  canDrawOverlays(): Promise<boolean>;
  requestOverlayPermission(): Promise<void>;
  startOverlay(isActive: boolean, startedAtMs: number, lastEndedAtMs: number): Promise<void>;
  updateOverlay(isActive: boolean, startedAtMs: number, lastEndedAtMs: number): Promise<void>;
  stopOverlay(): Promise<void>;
  getPendingToggleEvent?(): Promise<OverlayToggleEvent | null>;
  addListener?(
    eventName: 'onOverlayToggle' | 'onOverlayDismissed',
    listener: (event: OverlayToggleEvent | Record<string, never>) => void
  ): { remove(): void };
}

const nativeModule =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<FloatingOverlayNativeModule>('FloatingOverlay')
    : null;

export function isOverlaySupported(): boolean {
  return Platform.OS === 'android' && nativeModule !== null;
}

export async function canDrawOverlays(): Promise<boolean> {
  if (!nativeModule) {
    return false;
  }
  try {
    return await nativeModule.canDrawOverlays();
  } catch {
    return false;
  }
}

export async function requestOverlayPermission(): Promise<boolean> {
  if (!nativeModule) {
    return false;
  }
  try {
    await nativeModule.requestOverlayPermission();
    return true;
  } catch {
    return false;
  }
}

export async function startOverlay(state: OverlayTimerState): Promise<boolean> {
  if (!nativeModule) {
    return false;
  }
  try {
    await nativeModule.startOverlay(state.isActive, state.startedAtMs, state.lastEndedAtMs);
    return true;
  } catch {
    return false;
  }
}

export async function updateOverlay(state: OverlayTimerState): Promise<void> {
  if (!nativeModule) {
    return;
  }
  try {
    await nativeModule.updateOverlay(state.isActive, state.startedAtMs, state.lastEndedAtMs);
  } catch {
    // Ignore transient overlay update failures when service is stopped.
  }
}

export async function stopOverlay(): Promise<void> {
  if (!nativeModule) {
    return;
  }
  try {
    await nativeModule.stopOverlay();
  } catch {
    // Ignore stop errors if already stopped.
  }
}

export async function getPendingOverlayToggle(): Promise<OverlayToggleEvent | null> {
  if (!nativeModule?.getPendingToggleEvent) {
    return null;
  }
  try {
    return await nativeModule.getPendingToggleEvent();
  } catch {
    return null;
  }
}

export function addOverlayToggleListener(
  callback: (event: OverlayToggleEvent) => void
): () => void {
  if (!nativeModule?.addListener) {
    return () => {};
  }
  const sub = nativeModule.addListener('onOverlayToggle', (event) => {
    if (event && 'action' in event && 'timestampMs' in event) {
      callback(event as OverlayToggleEvent);
    }
  });
  return () => sub.remove();
}

export function addOverlayDismissedListener(callback: () => void): () => void {
  if (!nativeModule?.addListener) {
    return () => {};
  }
  const sub = nativeModule.addListener('onOverlayDismissed', () => {
    callback();
  });
  return () => sub.remove();
}
