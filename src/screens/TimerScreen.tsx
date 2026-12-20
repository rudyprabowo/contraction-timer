import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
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
    currentSession,
    settings,
    palette,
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
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isActive) {
      pulseAnim.stopAnimation();
      pulseAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isActive, pulseAnim]);

  const sortedDesc = useMemo(
    () => sortContractionsDesc(currentSession.contractions),
    [currentSession.contractions]
  );

  const latestContraction = sortedDesc[0] ?? null;

  const elapsedSec = useMemo(() => {
    if (isActive && activeContractionStart !== null) {
      return Math.max(0, Math.floor((now - activeContractionStart) / 1000));
    }
    if (latestContraction) {
      return Math.max(0, Math.floor((now - latestContraction.endedAt) / 1000));
    }
    return 0;
  }, [activeContractionStart, isActive, latestContraction, now]);

  const sinceLastStartSec = useMemo(() => {
    if (!latestContraction) {
      return null;
    }
    return Math.max(0, Math.floor((now - latestContraction.startedAt) / 1000));
  }, [latestContraction, now]);

  const pattern = useMemo(
    () => evaluatePattern(currentSession.contractions, settings.patternRule, now),
    [currentSession.contractions, now, settings.patternRule]
  );

  const recentThree = useMemo(() => {
    return sortedDesc.slice(0, 3).map((c, idx) => {
      const prev = sortedDesc[idx + 1];
      const interval = prev ? getIntervalSec(c, prev) : null;
      return {
        contraction: c,
        durationSec: getContractionDurationSec(c.startedAt, c.endedAt),
        intervalSec: interval,
      };
    });
  }, [sortedDesc]);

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

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.09],
  });
  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.32, 0.08],
  });

  const accent = isActive ? palette.activeAccent : palette.restAccent;
  const accentSurface = isActive ? palette.activeSurface : palette.restSurface;

  const patternBadgeColor =
    pattern.status === 'reached'
      ? palette.warning
      : pattern.status === 'approaching'
      ? palette.activeAccent
      : palette.restAccent;

  const patternBadgeText =
    pattern.status === 'reached'
      ? `${settings.patternRule.label} Met`
      : pattern.status === 'approaching'
      ? `Near ${settings.patternRule.label}`
      : pattern.count > 0
      ? `${pattern.count} in 1h`
      : settings.patternRule.label;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {isActive && settings.keepAwake ? <KeepAwakeGuard /> : null}

      {/* Compact top status strip */}
      <View
        style={[
          styles.statusStrip,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.statusLeft}>
          <Text style={[styles.statusKicker, { color: palette.textSecondary }]}>
            {isActive
              ? 'CONTRACTION IN PROGRESS'
              : latestContraction
              ? 'RESTING SINCE LAST'
              : 'READY WHEN YOU ARE'}
          </Text>
          <Text style={[styles.statusValue, { color: palette.textPrimary }]}>
            {isActive
              ? sinceLastStartSec !== null
                ? `${formatIntervalShort(sinceLastStartSec)} since prev start`
                : 'Breathe slowly and steadily'
              : latestContraction
              ? `${formatTimer(elapsedSec)} rest`
              : 'Tap below when a contraction begins'}
          </Text>
        </View>
        <Pressable
          style={[
            styles.patternBadge,
            { backgroundColor: palette.elevated, borderColor: patternBadgeColor },
          ]}
          onPress={onOpenSummary}
          accessibilityRole="button"
          accessibilityLabel="Open summary and pattern tracking"
        >
          <View style={[styles.badgeDot, { backgroundColor: patternBadgeColor }]} />
          <Text style={[styles.patternBadgeText, { color: palette.textPrimary }]}>
            {patternBadgeText}
          </Text>
        </Pressable>
      </View>

      {/* Hero accessible contraction toggle */}
      <View style={styles.heroWrap}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulseRing,
            {
              backgroundColor: accent,
              opacity: isActive ? pulseOpacity : 0,
              transform: [{ scale: isActive ? pulseScale : 1 }],
            },
          ]}
        />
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
            {
              backgroundColor: accentSurface,
              borderColor: accent,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            },
          ]}
        >
          <Text style={[styles.heroStateLabel, { color: accent }]}>
            {isActive ? 'TAP TO STOP' : 'START'}
          </Text>
          <Text style={[styles.heroTimer, { color: palette.textPrimary }]}>
            {isActive || latestContraction ? formatTimer(elapsedSec) : '00:00'}
          </Text>
          <Text style={[styles.heroSubLabel, { color: palette.textSecondary }]}>
            {isActive
              ? 'Contraction active'
              : latestContraction
              ? 'Rest timer · Tap to start next'
              : 'Tap when contraction starts'}
          </Text>
        </Pressable>
      </View>

      {/* Undo banner */}
      {undoAvailable && undoLabel ? (
        <View
          style={[
            styles.undoBanner,
            { backgroundColor: palette.elevated, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.undoText, { color: palette.textPrimary }]}>{undoLabel}</Text>
          <Pressable
            onPress={undoLastAction}
            hitSlop={10}
            style={[styles.undoBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
            accessibilityRole="button"
          >
            <Ionicons name="arrow-undo" size={16} color={palette.restAccent} />
            <Text style={[styles.undoBtnText, { color: palette.restAccent }]}>Undo</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Optional post-contraction intensity quick chips */}
      {!isActive && lastSavedContraction ? (
        <View
          style={[
            styles.intensityCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.intensityLabel, { color: palette.textSecondary }]}>
            Last wave ({formatDurationShort(
              getContractionDurationSec(lastSavedContraction.startedAt, lastSavedContraction.endedAt)
            )}) · Optional intensity
          </Text>
          <View style={styles.intensityRow}>
            {INTENSITY_OPTIONS.map((opt) => {
              const active = lastSavedContraction.intensity === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  style={[
                    styles.intensityChip,
                    {
                      backgroundColor: active ? palette.activeSurface : palette.elevated,
                      borderColor: active ? palette.activeAccent : palette.border,
                    },
                  ]}
                  onPress={() => setLastContractionIntensity(opt.value)}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.intensityChipText,
                      { color: active ? palette.activeAccent : palette.textPrimary },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Recent contractions preview */}
      <View
        style={[
          styles.recentCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.recentHeader}>
          <Text style={[styles.recentTitle, { color: palette.textPrimary }]}>Recent</Text>
          <Pressable onPress={onOpenSummary} hitSlop={8} accessibilityRole="button">
            <Text style={[styles.seeAllText, { color: palette.restAccent }]}>
              Summary & Log ›
            </Text>
          </Pressable>
        </View>

        {recentThree.length === 0 ? (
          <Text style={[styles.emptyText, { color: palette.textSecondary }]}>
            Your recent contractions will appear here with start time, duration, and interval.
          </Text>
        ) : (
          recentThree.map(({ contraction, durationSec, intervalSec }) => (
            <Pressable
              key={contraction.id}
              style={[styles.recentRow, { borderTopColor: palette.border }]}
              onPress={() => setEditingContraction(contraction)}
              accessibilityRole="button"
              accessibilityLabel={`Contraction at ${formatClockTime(contraction.startedAt)}, duration ${formatDurationShort(durationSec)}`}
            >
              <View style={styles.recentColStart}>
                <Text style={[styles.recentMain, { color: palette.textPrimary }]}>
                  {formatClockTime(contraction.startedAt)}
                </Text>
                {contraction.intensity ? (
                  <Text style={[styles.recentSub, { color: palette.activeAccent }]}>
                    {contraction.intensity}
                  </Text>
                ) : null}
              </View>
              <View style={styles.recentCol}>
                <Text style={[styles.recentCaption, { color: palette.textSecondary }]}>
                  Length
                </Text>
                <Text style={[styles.recentMetric, { color: palette.textPrimary }]}>
                  {formatDurationShort(durationSec)}
                </Text>
              </View>
              <View style={styles.recentCol}>
                <Text style={[styles.recentCaption, { color: palette.textSecondary }]}>
                  Interval
                </Text>
                <Text style={[styles.recentMetric, { color: palette.restAccent }]}>
                  {formatIntervalShort(intervalSec)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={palette.textSecondary} />
            </Pressable>
          ))
        )}
      </View>

      {/* Short tap accidental-press guard modal */}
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
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>
              Short tap ({shortTapCandidate?.durationSec ?? 0}s)
            </Text>
            <Text style={[styles.modalBody, { color: palette.textSecondary }]}>
              That was shorter than 5 seconds. Would you like to discard it as an accidental tap or keep it?
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalBtn, { borderColor: palette.border, backgroundColor: palette.elevated }]}
                onPress={() => setShortTapCandidate(null)}
              >
                <Text style={[styles.modalBtnText, { color: palette.textPrimary }]}>Keep</Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: palette.danger, borderColor: palette.danger }]}
                onPress={handleDiscardShortTap}
              >
                <Text style={[styles.modalBtnText, { color: '#FFFFFF' }]}>Discard</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <EditContractionModal
        contraction={editingContraction}
        onClose={() => setEditingContraction(null)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 18,
  },
  statusStrip: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  statusLeft: {
    flex: 1,
    gap: 2,
  },
  statusKicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  statusValue: {
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  patternBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 6,
  },
  badgeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  patternBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 12,
    minHeight: 286,
  },
  pulseRing: {
    position: 'absolute',
    width: 266,
    height: 266,
    borderRadius: 133,
  },
  heroButton: {
    width: 252,
    height: 252,
    borderRadius: 126,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    gap: 6,
  },
  heroStateLabel: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  heroTimer: {
    fontSize: 54,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  heroSubLabel: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  undoBanner: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  undoText: {
    fontSize: 14,
    fontWeight: '600',
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  undoBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  intensityCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  intensityLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  intensityRow: {
    flexDirection: 'row',
    gap: 10,
  },
  intensityChip: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  intensityChipText: {
    fontSize: 15,
    fontWeight: '600',
  },
  recentCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 6,
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  recentTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
    paddingBottom: 10,
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    gap: 10,
  },
  recentColStart: {
    flex: 1.2,
  },
  recentCol: {
    flex: 1,
  },
  recentMain: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  recentSub: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'capitalize',
    marginTop: 2,
  },
  recentCaption: {
    fontSize: 11,
    fontWeight: '600',
  },
  recentMetric: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  modalBody: {
    fontSize: 15,
    lineHeight: 22,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
  },
  modalBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
