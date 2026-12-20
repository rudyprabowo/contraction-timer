import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { Ionicons } from '@expo/vector-icons';
import { useContractions } from '../context/ContractionContext';
import { Contraction, Intensity } from '../types/contraction';
import {
  evaluatePattern,
  formatClockTime,
  formatDurationShort,
  formatIntervalShort,
  formatTimer,
  getContractionDurationSec,
  getIntervalSec,
  sortContractionsDesc,
} from '../utils/contractionMath';
import { EditContractionModal } from '../components/EditContractionModal';

const KeepAwakeGuard: React.FC = () => {
  useKeepAwake();
  return null;
};

interface TimerScreenProps {
  onOpenSummary: () => void;
}

const INTENSITY_OPTIONS: { value: Intensity; label: string }[] = [
  { value: 'mild', label: 'Mild' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'strong', label: 'Strong' },
];

export const TimerScreen: React.FC<TimerScreenProps> = ({ onOpenSummary }) => {
  const {
    now,
    activeContractionStart,
    activeStartedByName,
    currentSession,
    settings,
    palette,
    styleSpec,
    undoAvailable,
    undoLabel,
    lastSavedContraction,
    startContraction,
    stopContraction,
    undoLastAction,
    setLastContractionIntensity,
    deleteContraction,
  } = useContractions();

  const [shortTapCandidate, setShortTapCandidate] = useState<{
    contraction: Contraction;
    durationSec: number;
  } | null>(null);
  const [editingContraction, setEditingContraction] = useState<Contraction | null>(null);

  const isActive = activeContractionStart !== null;
  const breathAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isActive) {
      breathAnim.stopAnimation();
      breathAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathAnim, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathAnim, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isActive, breathAnim]);

  const sortedDesc = useMemo(
    () => sortContractionsDesc(currentSession.contractions),
    [currentSession.contractions]
  );

  const latestContraction = sortedDesc[0] ?? null;
  const prevContraction = sortedDesc[1] ?? null;

  const elapsedSec = useMemo(() => {
    if (isActive && activeContractionStart !== null) {
      return Math.max(0, Math.floor((now - activeContractionStart) / 1000));
    }
    if (latestContraction) {
      return Math.max(0, Math.floor((now - latestContraction.endedAt) / 1000));
    }
    return 0;
  }, [activeContractionStart, isActive, latestContraction, now]);

  const sincePrevStartSec = useMemo(() => {
    if (!latestContraction) {
      return null;
    }
    return Math.max(0, Math.floor((now - latestContraction.startedAt) / 1000));
  }, [latestContraction, now]);

  const pattern = useMemo(
    () => evaluatePattern(currentSession.contractions, settings.patternRule, now),
    [currentSession.contractions, now, settings.patternRule]
  );

  const handleTogglePress = () => {
    if (isActive) {
      const result = stopContraction();
      if (result && result.isTooShort) {
        setShortTapCandidate({
          contraction: result.contraction,
          durationSec: result.durationSec,
        });
      }
    } else {
      startContraction();
    }
  };

  const handleDiscardShortTap = () => {
    if (shortTapCandidate) {
      deleteContraction(shortTapCandidate.contraction.id);
      setShortTapCandidate(null);
    }
  };

  const accent = isActive ? palette.activeAccent : palette.restAccent;
  const accentSurface = isActive ? palette.activeSurface : palette.restSurface;

  const outerScale = breathAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.14],
  });
  const outerOpacity = breathAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.22, 0.05],
  });
  const midScale = breathAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.07],
  });
  const midOpacity = breathAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.26, 0.12],
  });

  // Whisper-quiet top status line — explicitly states what is currently being recorded
  const statusLine = isActive
    ? activeStartedByName
      ? `Recording contraction · by ${activeStartedByName}`
      : sincePrevStartSec !== null
      ? `Recording contraction · ${formatIntervalShort(sincePrevStartSec)} since last`
      : 'Recording contraction'
    : latestContraction
    ? `Relaxing · ${formatTimer(elapsedSec)}`
    : 'Ready to record contraction';

  const patternCueColor =
    pattern.status === 'reached'
      ? palette.warning
      : pattern.status === 'approaching'
      ? palette.activeAccent
      : palette.textMuted;

  const patternCue =
    pattern.status === 'reached'
      ? `${settings.patternRule.label} pattern met`
      : pattern.status === 'approaching'
      ? `Approaching ${settings.patternRule.label}`
      : pattern.count > 0
      ? `${pattern.count} in the last hour`
      : `Tracking ${settings.patternRule.label}`;

  const latestDuration = latestContraction
    ? getContractionDurationSec(latestContraction.startedAt, latestContraction.endedAt)
    : null;
  const latestInterval =
    latestContraction && prevContraction
      ? getIntervalSec(latestContraction, prevContraction)
      : null;

  return (
    <View style={styles.container}>
      {isActive && settings.keepAwake ? <KeepAwakeGuard /> : null}

      {/* Whisper-quiet top status zone */}
      <View style={styles.topZone}>
        <View style={styles.statusInline}>
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: isActive ? palette.activeAccent : palette.restAccent,
                opacity: isActive ? 1 : 0.7,
              },
            ]}
          />
          <Text
            style={[
              styles.statusText,
              {
                color: palette.textSecondary,
                fontFamily: styleSpec.displayFont,
                textTransform: styleSpec.uppercaseLabels ? 'uppercase' : 'none',
                letterSpacing: styleSpec.uppercaseLabels ? 1.1 : 0.2,
                fontSize: styleSpec.uppercaseLabels ? 12 : 14,
              },
            ]}
          >
            {statusLine}
          </Text>
        </View>

        <Pressable
          onPress={onOpenSummary}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Open summary and pattern tracking"
        >
          <Text
            style={[
              styles.patternCue,
              {
                color: patternCueColor,
                fontFamily: styleSpec.displayFont,
                letterSpacing: styleSpec.uppercaseLabels ? 0.6 : 0.1,
              },
            ]}
          >
            {patternCue} ›
          </Text>
        </Pressable>
      </View>

      {/* Pure Focus Centerpiece */}
      <View style={styles.centerZone}>
        {styleSpec.heroShape === 'orb' ? (
          <>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.haloOuter,
                {
                  backgroundColor: accent,
                  opacity: isActive ? outerOpacity : 0.08,
                  transform: [{ scale: isActive ? outerScale : 1 }],
                },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.haloMid,
                {
                  backgroundColor: accent,
                  opacity: isActive ? midOpacity : 0.12,
                  transform: [{ scale: isActive ? midScale : 1 }],
                },
              ]}
            />
          </>
        ) : null}

        {styleSpec.heroShape === 'ring' ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.journalOuterRing,
              {
                borderColor: accent,
                opacity: isActive ? 0.5 : 0.22,
                transform: [{ scale: isActive ? midScale : 1 }],
              },
            ]}
          />
        ) : null}

        <Pressable
          onPress={handleTogglePress}
          accessibilityRole="button"
          accessibilityState={{ checked: isActive }}
          accessibilityLabel={
            isActive
              ? `Stop contraction timer. Elapsed ${formatTimer(elapsedSec)}`
              : 'Start contraction timer'
          }
          style={({ pressed }) => [
            styles.heroButton,
            styleSpec.heroShape === 'pad' ? styles.heroPad : styles.heroCircle,
            {
              backgroundColor:
                styleSpec.heroShape === 'ring' ? palette.bg : accentSurface,
              borderColor:
                styleSpec.heroShape === 'orb'
                  ? 'transparent'
                  : accent,
              borderRadius: styleSpec.heroBorderRadius,
              borderWidth: styleSpec.heroBorderWidth,
              transform: [{ scale: pressed ? 0.965 : 1 }],
            },
          ]}
        >
          {styleSpec.heroShape === 'pad' ? (
            <View
              style={[
                styles.ledDot,
                {
                  backgroundColor: isActive ? palette.activeAccent : palette.textMuted,
                },
              ]}
            />
          ) : null}

          <Text
            style={[
              styles.heroActionLabel,
              {
                color: accent,
                fontFamily: styleSpec.displayFont,
                letterSpacing: styleSpec.heroShape === 'pad' ? 1.8 : 1.4,
              },
            ]}
          >
            {isActive ? 'STOP CONTRACTION' : 'START CONTRACTION'}
          </Text>

          <Text
            style={[
              styles.heroTimer,
              {
                color: palette.textPrimary,
                fontFamily: styleSpec.timerFont,
                fontWeight: styleSpec.timerWeight,
                letterSpacing: styleSpec.timerLetterSpacing,
                fontSize: styleSpec.heroShape === 'pad' ? 54 : 64,
              },
            ]}
          >
            {isActive || latestContraction ? formatTimer(elapsedSec) : '00:00'}
          </Text>

          <Text
            style={[
              styles.heroHint,
              {
                color: palette.textSecondary,
                fontFamily: styleSpec.displayFont,
              },
            ]}
          >
            {isActive
              ? 'Tap when wave ends · starts relax timer'
              : latestContraction
              ? 'Recording relax · tap for next wave'
              : 'Tap when wave begins'}
          </Text>
        </Pressable>
      </View>

      {/* Quiet bottom zone: undo / optional intensity / single last line */}
      <View style={styles.bottomZone}>
        {undoAvailable && undoLabel ? (
          <View style={styles.undoInline}>
            <Text style={[styles.undoText, { color: palette.textSecondary }]}>
              {undoLabel}
            </Text>
            <Pressable
              onPress={undoLastAction}
              hitSlop={12}
              style={styles.undoLink}
              accessibilityRole="button"
            >
              <Ionicons name="arrow-undo-outline" size={14} color={palette.restAccent} />
              <Text style={[styles.undoLinkText, { color: palette.restAccent }]}>Undo</Text>
            </Pressable>
          </View>
        ) : null}

        {!isActive && lastSavedContraction ? (
          <View style={styles.intensityWrap}>
            <Text style={[styles.intensityCaption, { color: palette.textMuted }]}>
              Last wave · {formatDurationShort(
                getContractionDurationSec(lastSavedContraction.startedAt, lastSavedContraction.endedAt)
              )}
            </Text>
            <View style={styles.intensityRow}>
              {INTENSITY_OPTIONS.map((opt) => {
                const selected = lastSavedContraction.intensity === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setLastContractionIntensity(opt.value)}
                    style={({ pressed }) => [
                      styles.intensityOption,
                      {
                        backgroundColor: selected ? palette.activeSurface : 'transparent',
                        borderColor: selected ? palette.activeAccent : palette.hairline,
                        opacity: pressed ? 0.65 : 1,
                      },
                    ]}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        styles.intensityText,
                        {
                          color: selected ? palette.activeAccent : palette.textSecondary,
                          fontFamily: styleSpec.displayFont,
                          fontWeight: selected ? '600' : '400',
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : latestContraction && latestDuration !== null ? (
          <Pressable
            style={[styles.lastLine, { borderTopColor: palette.hairline }]}
            onPress={() => setEditingContraction(latestContraction)}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.lastLineText,
                { color: palette.textSecondary, fontFamily: styleSpec.displayFont },
              ]}
            >
              Last {formatClockTime(latestContraction.startedAt)} · {formatDurationShort(latestDuration)}
              {latestInterval !== null ? ` · ${formatIntervalShort(latestInterval)} apart` : ''}
            </Text>
            <Ionicons name="chevron-forward" size={14} color={palette.textMuted} />
          </Pressable>
        ) : (
          <View style={styles.bottomSpacer} />
        )}
      </View>

      {/* Clean accidental-tap confirmation modal (<5s) */}
      <Modal
        visible={shortTapCandidate !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setShortTapCandidate(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: palette.surface,
                borderRadius: Math.max(16, styleSpec.sectionRadius),
              },
            ]}
          >
            <Text
              style={[
                styles.modalTitle,
                { color: palette.textPrimary, fontFamily: styleSpec.displayFont },
              ]}
            >
              Short tap ({shortTapCandidate?.durationSec ?? 0}s)
            </Text>
            <Text style={[styles.modalBody, { color: palette.textSecondary }]}>
              That lasted less than 5 seconds. Discard it as an accidental tap or keep it?
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: palette.elevated }]}
                onPress={() => setShortTapCandidate(null)}
              >
                <Text style={[styles.modalBtnText, { color: palette.textPrimary }]}>Keep</Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: palette.dangerSurface }]}
                onPress={handleDiscardShortTap}
              >
                <Text style={[styles.modalBtnText, { color: palette.danger }]}>Discard</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <EditContractionModal
        contraction={editingContraction}
        onClose={() => setEditingContraction(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
  },
  topZone: {
    alignItems: 'center',
    paddingTop: 22,
    gap: 8,
  },
  statusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  patternCue: {
    fontSize: 13,
    fontWeight: '500',
  },
  centerZone: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloOuter: {
    position: 'absolute',
    width: 312,
    height: 312,
    borderRadius: 156,
  },
  haloMid: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  journalOuterRing: {
    position: 'absolute',
    width: 274,
    height: 274,
    borderRadius: 137,
    borderWidth: 1,
  },
  heroButton: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 24,
  },
  heroCircle: {
    width: 248,
    height: 248,
  },
  heroPad: {
    width: 264,
    height: 228,
  },
  ledDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginBottom: 4,
  },
  heroActionLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroTimer: {
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  heroHint: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 2,
  },
  bottomZone: {
    paddingBottom: 24,
    minHeight: 112,
    justifyContent: 'flex-end',
    gap: 14,
  },
  undoInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  undoText: {
    fontSize: 13,
  },
  undoLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  undoLinkText: {
    fontSize: 13,
    fontWeight: '600',
  },
  intensityWrap: {
    alignItems: 'center',
    gap: 10,
  },
  intensityCaption: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  intensityRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  intensityOption: {
    flex: 1,
    minHeight: 44,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  intensityText: {
    fontSize: 14,
  },
  lastLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 16,
  },
  lastLineText: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  bottomSpacer: {
    height: 36,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 28,
  },
  modalCard: {
    padding: 24,
    gap: 12,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
  },
  modalBody: {
    fontSize: 15,
    lineHeight: 22,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  modalBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
