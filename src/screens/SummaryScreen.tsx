import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useContractions } from '../context/ContractionContext';
import { Contraction, LaborSession } from '../types/contraction';
import {
  buildTextSummary,
  evaluatePattern,
  formatClockTime,
  formatDateTime,
  formatDurationShort,
  formatIntervalShort,
  formatWindowMinutes,
  getContractionDurationSec,
  getIntervalSec,
  getLastHourStats,
  MEDICAL_DISCLAIMER,
  sortContractionsDesc,
} from '../utils/contractionMath';
import { EditContractionModal } from '../components/EditContractionModal';

interface SummaryScreenProps {
  onOpenCallModal: () => void;
}

export const SummaryScreen: React.FC<SummaryScreenProps> = ({ onOpenCallModal }) => {
  const {
    now,
    currentSession,
    archivedSessions,
    settings,
    palette,
    setWaterBrokeAt,
    startNewSession,
    deleteArchivedSession,
  } = useContractions();

  const [editingContraction, setEditingContraction] = useState<Contraction | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const rule = settings.patternRule;
  const stats = useMemo(
    () => getLastHourStats(currentSession.contractions, now, rule.windowMinutes),
    [currentSession.contractions, now, rule.windowMinutes]
  );
  const pattern = useMemo(
    () => evaluatePattern(currentSession.contractions, rule, now),
    [currentSession.contractions, now, rule]
  );
  const sortedDesc = useMemo(
    () => sortContractionsDesc(currentSession.contractions),
    [currentSession.contractions]
  );

  const handleShare = async (scope: 'last_hour' | 'full') => {
    const message = buildTextSummary(currentSession, scope, rule, Date.now());
    try {
      await Share.share({ message, title: `ContractionTimer — ${currentSession.name}` });
    } catch {
      Alert.alert('Unable to share', 'Try copying the summary instead.');
    }
  };

  const handleCopy = async () => {
    const message = buildTextSummary(currentSession, 'full', rule, Date.now());
    await Clipboard.setStringAsync(message);
    setCopyFeedback('Copied to clipboard');
    setTimeout(() => setCopyFeedback(null), 2200);
  };

  const handleWaterBrokeToggle = () => {
    if (currentSession.waterBrokeAt) {
      Alert.alert(
        'Water broke timestamp',
        `Logged at ${formatDateTime(currentSession.waterBrokeAt)}.`,
        [
          { text: 'Keep', style: 'cancel' },
          { text: 'Update to Now', onPress: () => setWaterBrokeAt(Date.now()) },
          { text: 'Clear', style: 'destructive', onPress: () => setWaterBrokeAt(null) },
        ]
      );
    } else {
      setWaterBrokeAt(Date.now());
    }
  };

  const handleNewSession = () => {
    if (currentSession.contractions.length === 0 && !currentSession.waterBrokeAt) {
      Alert.alert('Current session is empty', 'Start timing contractions before archiving.');
      return;
    }
    Alert.alert(
      'Start a new session?',
      'This will archive the current session into Past Sessions so you can start fresh.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Archive & Start Fresh', onPress: () => startNewSession() },
      ]
    );
  };

  const handleShareArchived = async (session: LaborSession) => {
    const text = buildTextSummary(session, 'full', rule, session.endedAt ?? Date.now());
    try {
      await Share.share({ message: text, title: session.name });
    } catch {
      Alert.alert('Unable to share', 'Please try again.');
    }
  };

  const patternAccent =
    pattern.status === 'reached'
      ? palette.warning
      : pattern.status === 'approaching'
      ? palette.activeAccent
      : palette.restAccent;

  const patternSurface =
    pattern.status === 'reached'
      ? palette.warningSurface
      : pattern.status === 'approaching'
      ? palette.activeSurface
      : palette.elevated;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Rolling 1-hour stats */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
          Last {formatWindowMinutes(rule.windowMinutes)}
        </Text>
        <View style={styles.statsGrid}>
          <View style={[styles.statBox, { backgroundColor: palette.elevated }]}>
            <Text style={[styles.statLabel, { color: palette.textSecondary }]}>Count</Text>
            <Text style={[styles.statValue, { color: palette.textPrimary }]}>{stats.count}</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: palette.elevated }]}>
            <Text style={[styles.statLabel, { color: palette.textSecondary }]}>Avg Length</Text>
            <Text style={[styles.statValue, { color: palette.activeAccent }]}>
              {stats.avgDurationSec !== null ? formatDurationShort(stats.avgDurationSec) : '—'}
            </Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: palette.elevated }]}>
            <Text style={[styles.statLabel, { color: palette.textSecondary }]}>Avg Interval</Text>
            <Text style={[styles.statValue, { color: palette.restAccent }]}>
              {formatIntervalShort(stats.avgIntervalSec)}
            </Text>
          </View>
        </View>

        {/* Pattern tracking box */}
        <View
          style={[
            styles.patternCard,
            { backgroundColor: patternSurface, borderColor: patternAccent },
          ]}
        >
          <View style={styles.patternHeader}>
            <Ionicons
              name={pattern.status === 'reached' ? 'alert-circle' : 'analytics-outline'}
              size={20}
              color={patternAccent}
            />
            <Text style={[styles.patternTitle, { color: palette.textPrimary }]}>
              Pattern Guide · {rule.label}
            </Text>
          </View>
          <Text style={[styles.patternSummary, { color: palette.textPrimary }]}>
            {pattern.summaryText}
          </Text>
          <View style={styles.checkRow}>
            <CheckPill
              met={pattern.intervalMet}
              label={`≤${rule.intervalMinutes}m apart`}
              palette={palette}
            />
            <CheckPill
              met={pattern.durationMet}
              label={`≥${formatDurationShort(rule.durationSeconds)}`}
              palette={palette}
            />
            <CheckPill
              met={pattern.spanMet}
              label={`${pattern.spanMinutes}m / ${rule.windowMinutes}m`}
              palette={palette}
            />
          </View>
        </View>
      </View>

      {/* Water broke quick toggle */}
      <Pressable
        style={[
          styles.waterRow,
          {
            backgroundColor: currentSession.waterBrokeAt ? palette.restSurface : palette.surface,
            borderColor: currentSession.waterBrokeAt ? palette.restAccent : palette.border,
          },
        ]}
        onPress={handleWaterBrokeToggle}
        accessibilityRole="button"
      >
        <Ionicons
          name={currentSession.waterBrokeAt ? 'water' : 'water-outline'}
          size={22}
          color={palette.restAccent}
        />
        <View style={styles.waterTextWrap}>
          <Text style={[styles.waterTitle, { color: palette.textPrimary }]}>
            {currentSession.waterBrokeAt ? 'Water Broke Logged' : 'Log Water Broke'}
          </Text>
          <Text style={[styles.waterSub, { color: palette.textSecondary }]}>
            {currentSession.waterBrokeAt
              ? `${formatDateTime(currentSession.waterBrokeAt)} · Tap to update or clear`
              : 'Optional timestamp to share with your care team'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={palette.textSecondary} />
      </Pressable>

      {/* Export / Share */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Export Summary</Text>
        <View style={styles.exportRow}>
          <Pressable
            style={[styles.exportBtn, { backgroundColor: palette.elevated, borderColor: palette.border }]}
            onPress={() => handleShare('last_hour')}
            accessibilityRole="button"
          >
            <Ionicons name="share-outline" size={18} color={palette.textPrimary} />
            <Text style={[styles.exportBtnText, { color: palette.textPrimary }]}>Last Hour</Text>
          </Pressable>
          <Pressable
            style={[styles.exportBtn, { backgroundColor: palette.elevated, borderColor: palette.border }]}
            onPress={() => handleShare('full')}
            accessibilityRole="button"
          >
            <Ionicons name="document-text-outline" size={18} color={palette.textPrimary} />
            <Text style={[styles.exportBtnText, { color: palette.textPrimary }]}>Full Log</Text>
          </Pressable>
          <Pressable
            style={[styles.exportBtn, { backgroundColor: palette.restSurface, borderColor: palette.restAccent }]}
            onPress={handleCopy}
            accessibilityRole="button"
          >
            <Ionicons name="copy-outline" size={18} color={palette.restAccent} />
            <Text style={[styles.exportBtnText, { color: palette.restAccent }]}>Copy</Text>
          </Pressable>
        </View>
        {copyFeedback ? (
          <Text style={[styles.copyNote, { color: palette.restAccent }]}>{copyFeedback}</Text>
        ) : null}
      </View>

      {/* Contraction Log */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.logHeader}>
          <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
            {currentSession.name} ({sortedDesc.length})
          </Text>
          <Pressable onPress={handleNewSession} hitSlop={8} accessibilityRole="button">
            <Text style={[styles.newSessionText, { color: palette.restAccent }]}>
              New Session
            </Text>
          </Pressable>
        </View>

        {sortedDesc.length === 0 ? (
          <Text style={[styles.emptyText, { color: palette.textSecondary }]}>
            No contractions logged in this session yet. Tap any future entry to edit time, intensity, or notes.
          </Text>
        ) : (
          sortedDesc.map((c, idx) => {
            const prev = sortedDesc[idx + 1];
            const dur = getContractionDurationSec(c.startedAt, c.endedAt);
            const interval = prev ? getIntervalSec(c, prev) : null;
            return (
              <Pressable
                key={c.id}
                style={[styles.logRow, { borderTopColor: palette.border }]}
                onPress={() => setEditingContraction(c)}
                accessibilityRole="button"
              >
                <View style={styles.logMainRow}>
                  <View style={styles.logColStart}>
                    <Text style={[styles.logTime, { color: palette.textPrimary }]}>
                      {formatClockTime(c.startedAt)}
                    </Text>
                    {c.intensity ? (
                      <Text style={[styles.intensityTag, { color: palette.activeAccent }]}>
                        {c.intensity}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.logCol}>
                    <Text style={[styles.logCaption, { color: palette.textSecondary }]}>Length</Text>
                    <Text style={[styles.logMetric, { color: palette.textPrimary }]}>
                      {formatDurationShort(dur)}
                    </Text>
                  </View>
                  <View style={styles.logCol}>
                    <Text style={[styles.logCaption, { color: palette.textSecondary }]}>
                      Interval
                    </Text>
                    <Text style={[styles.logMetric, { color: palette.restAccent }]}>
                      {formatIntervalShort(interval)}
                    </Text>
                  </View>
                  <Ionicons name="create-outline" size={18} color={palette.textSecondary} />
                </View>
                {c.note ? (
                  <Text style={[styles.notePreview, { color: palette.textSecondary }]} numberOfLines={2}>
                    “{c.note}”
                  </Text>
                ) : null}
              </Pressable>
            );
          })
        )}
      </View>

      {/* Archived Sessions */}
      {archivedSessions.length > 0 ? (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Pressable
            style={styles.logHeader}
            onPress={() => setShowArchived((v) => !v)}
            accessibilityRole="button"
          >
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
              Past Sessions ({archivedSessions.length})
            </Text>
            <Ionicons
              name={showArchived ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={palette.textSecondary}
            />
          </Pressable>
          {showArchived
            ? archivedSessions.map((session) => (
                <View
                  key={session.id}
                  style={[styles.archiveRow, { borderTopColor: palette.border }]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.logTime, { color: palette.textPrimary }]}>
                      {session.name}
                    </Text>
                    <Text style={[styles.logCaption, { color: palette.textSecondary }]}>
                      {session.contractions.length} contractions · {formatDateTime(session.createdAt)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleShareArchived(session)}
                    hitSlop={10}
                    accessibilityLabel={`Share ${session.name}`}
                  >
                    <Ionicons name="share-outline" size={20} color={palette.restAccent} />
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      Alert.alert('Delete archived session?', `Remove ${session.name}?`, [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: () => deleteArchivedSession(session.id),
                        },
                      ])
                    }
                    hitSlop={10}
                    accessibilityLabel={`Delete ${session.name}`}
                  >
                    <Ionicons name="trash-outline" size={20} color={palette.danger} />
                  </Pressable>
                </View>
              ))
            : null}
        </View>
      ) : null}

      {/* Supportive medical disclaimer */}
      <View
        style={[
          styles.disclaimerCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.disclaimerText, { color: palette.textSecondary }]}>
          {MEDICAL_DISCLAIMER}
        </Text>
        <Pressable
          style={[
            styles.callBtn,
            { backgroundColor: palette.activeSurface, borderColor: palette.activeAccent },
          ]}
          onPress={onOpenCallModal}
          accessibilityRole="button"
        >
          <Ionicons name="call" size={18} color={palette.activeAccent} />
          <Text style={[styles.callBtnText, { color: palette.activeAccent }]}>
            Call Care Provider / Emergency
          </Text>
        </Pressable>
      </View>

      <EditContractionModal
        contraction={editingContraction}
        onClose={() => setEditingContraction(null)}
      />
    </ScrollView>
  );
};

const CheckPill: React.FC<{
  met: boolean;
  label: string;
  palette: ReturnType<typeof useContractions>['palette'];
}> = ({ met, label, palette }) => (
  <View
    style={[
      styles.checkPill,
      {
        backgroundColor: met ? palette.restSurface : palette.surface,
        borderColor: met ? palette.restAccent : palette.border,
      },
    ]}
  >
    <Ionicons
      name={met ? 'checkmark-circle' : 'ellipse-outline'}
      size={14}
      color={met ? palette.restAccent : palette.textSecondary}
    />
    <Text style={[styles.checkPillText, { color: palette.textPrimary }]}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 14,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  statBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  statValue: {
    fontSize: 19,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  patternCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  patternHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  patternTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  patternSummary: {
    fontSize: 14,
    lineHeight: 20,
  },
  checkRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  checkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  checkPillText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  waterRow: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  waterTextWrap: {
    flex: 1,
    gap: 2,
  },
  waterTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  waterSub: {
    fontSize: 13,
  },
  exportRow: {
    flexDirection: 'row',
    gap: 8,
  },
  exportBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  exportBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  copyNote: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  logHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  newSessionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  logRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    gap: 6,
  },
  logMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logColStart: { flex: 1.2 },
  logCol: { flex: 1 },
  logTime: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  intensityTag: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'capitalize',
    marginTop: 2,
  },
  logCaption: {
    fontSize: 11,
    fontWeight: '600',
  },
  logMetric: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  notePreview: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  archiveRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  disclaimerCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  disclaimerText: {
    fontSize: 13,
    lineHeight: 19,
  },
  callBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  callBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
