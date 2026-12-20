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
    styleSpec,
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
    setCopyFeedback('Copied');
    setTimeout(() => setCopyFeedback(null), 2000);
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
      Alert.alert('Session is empty', 'Time a contraction before starting a fresh session.');
      return;
    }
    Alert.alert(
      'Start a new session?',
      'This archives the current log into Past Sessions so you can begin fresh.',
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

  const sectionLabelStyle = [
    styles.sectionLabel,
    {
      color: palette.textMuted,
      textTransform: (styleSpec.uppercaseLabels ? 'uppercase' : 'none') as 'uppercase' | 'none',
      letterSpacing: styleSpec.uppercaseLabels ? 1.1 : 0.3,
    },
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Open editorial rolling-hour metrics */}
      <View style={styles.section}>
        <Text style={sectionLabelStyle}>
          Last {formatWindowMinutes(rule.windowMinutes)}
        </Text>
        <View style={styles.metricsRow}>
          <View style={styles.metricBlock}>
            <Text
              style={[
                styles.metricValue,
                {
                  color: palette.textPrimary,
                  fontFamily: styleSpec.timerFont,
                  fontWeight: styleSpec.timerWeight,
                },
              ]}
            >
              {stats.count}
            </Text>
            <Text style={[styles.metricCaption, { color: palette.textSecondary }]}>
              Count
            </Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: palette.hairline }]} />
          <View style={styles.metricBlock}>
            <Text
              style={[
                styles.metricValue,
                {
                  color: palette.activeAccent,
                  fontFamily: styleSpec.timerFont,
                  fontWeight: styleSpec.timerWeight,
                },
              ]}
            >
              {stats.avgDurationSec !== null ? formatDurationShort(stats.avgDurationSec) : '—'}
            </Text>
            <Text style={[styles.metricCaption, { color: palette.textSecondary }]}>
              Avg length
            </Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: palette.hairline }]} />
          <View style={styles.metricBlock}>
            <Text
              style={[
                styles.metricValue,
                {
                  color: palette.restAccent,
                  fontFamily: styleSpec.timerFont,
                  fontWeight: styleSpec.timerWeight,
                },
              ]}
            >
              {formatIntervalShort(stats.avgIntervalSec)}
            </Text>
            <Text style={[styles.metricCaption, { color: palette.textSecondary }]}>
              Avg interval
            </Text>
          </View>
        </View>
      </View>

      {/* Calm pattern guide strip */}
      <View
        style={[
          styles.patternStrip,
          {
            backgroundColor:
              pattern.status === 'reached'
                ? palette.warningSurface
                : pattern.status === 'approaching'
                ? palette.activeSurface
                : palette.surface,
            borderRadius: styleSpec.sectionRadius,
            borderWidth: styleSpec.sectionBorderWidth,
            borderColor: palette.border,
          },
        ]}
      >
        <View style={styles.patternHeaderRow}>
          <View style={[styles.patternDot, { backgroundColor: patternAccent }]} />
          <Text
            style={[
              styles.patternHeading,
              {
                color: palette.textPrimary,
                fontFamily: styleSpec.displayFont,
              },
            ]}
          >
            Pattern · {rule.label}
          </Text>
        </View>
        <Text style={[styles.patternBody, { color: palette.textSecondary }]}>
          {pattern.summaryText}
        </Text>
        <View style={styles.criteriaRow}>
          <CriterionItem
            met={pattern.intervalMet}
            label={`≤${rule.intervalMinutes}m apart`}
            palette={palette}
          />
          <CriterionItem
            met={pattern.durationMet}
            label={`≥${formatDurationShort(rule.durationSeconds)}`}
            palette={palette}
          />
          <CriterionItem
            met={pattern.spanMet}
            label={`${pattern.spanMinutes}/${rule.windowMinutes}m`}
            palette={palette}
          />
        </View>
      </View>

      {/* Quick utility row: Water broke + Share */}
      <View style={[styles.ruleSection, { borderTopColor: palette.hairline }]}>
        <Pressable
          style={styles.listActionRow}
          onPress={handleWaterBrokeToggle}
          accessibilityRole="button"
        >
          <Ionicons
            name={currentSession.waterBrokeAt ? 'water' : 'water-outline'}
            size={19}
            color={currentSession.waterBrokeAt ? palette.restAccent : palette.textSecondary}
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
              {currentSession.waterBrokeAt ? 'Water broke logged' : 'Log water broke'}
            </Text>
            {currentSession.waterBrokeAt ? (
              <Text style={[styles.rowSub, { color: palette.restAccent }]}>
                {formatDateTime(currentSession.waterBrokeAt)}
              </Text>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
        </Pressable>

        <View style={[styles.exportStrip, { borderTopColor: palette.hairline }]}>
          <Pressable
            style={styles.exportTextBtn}
            onPress={() => handleShare('last_hour')}
            accessibilityRole="button"
          >
            <Ionicons name="share-outline" size={16} color={palette.textPrimary} />
            <Text style={[styles.exportLabel, { color: palette.textPrimary }]}>Share hour</Text>
          </Pressable>
          <Pressable
            style={styles.exportTextBtn}
            onPress={() => handleShare('full')}
            accessibilityRole="button"
          >
            <Ionicons name="document-text-outline" size={16} color={palette.textPrimary} />
            <Text style={[styles.exportLabel, { color: palette.textPrimary }]}>Share log</Text>
          </Pressable>
          <Pressable
            style={styles.exportTextBtn}
            onPress={handleCopy}
            accessibilityRole="button"
          >
            <Ionicons name="copy-outline" size={16} color={palette.restAccent} />
            <Text style={[styles.exportLabel, { color: palette.restAccent }]}>
              {copyFeedback ?? 'Copy'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Ledger-style contraction timeline */}
      <View style={[styles.ruleSection, { borderTopColor: palette.hairline }]}>
        <View style={styles.logHeaderRow}>
          <Text
            style={[
              styles.logHeading,
              { color: palette.textPrimary, fontFamily: styleSpec.displayFont },
            ]}
          >
            {currentSession.name}
          </Text>
          <Pressable onPress={handleNewSession} hitSlop={8} accessibilityRole="button">
            <Text style={[styles.linkText, { color: palette.restAccent }]}>New session</Text>
          </Pressable>
        </View>

        {sortedDesc.length === 0 ? (
          <Text style={[styles.emptyCopy, { color: palette.textMuted }]}>
            No contractions recorded in this session yet.
          </Text>
        ) : (
          <View>
            <View style={[styles.tableHeader, { borderBottomColor: palette.hairline }]}>
              <Text style={[styles.th, styles.colStart, { color: palette.textMuted }]}>Start</Text>
              <Text style={[styles.th, styles.colMid, { color: palette.textMuted }]}>Length</Text>
              <Text style={[styles.th, styles.colMid, { color: palette.textMuted }]}>Interval</Text>
              <View style={styles.colChevron} />
            </View>
            {sortedDesc.map((c, idx) => {
              const prev = sortedDesc[idx + 1];
              const dur = getContractionDurationSec(c.startedAt, c.endedAt);
              const interval = prev ? getIntervalSec(c, prev) : null;
              return (
                <Pressable
                  key={c.id}
                  style={[styles.tableRow, { borderBottomColor: palette.hairline }]}
                  onPress={() => setEditingContraction(c)}
                  accessibilityRole="button"
                >
                  <View style={styles.tableMain}>
                    <View style={styles.colStart}>
                      <Text style={[styles.tdStart, { color: palette.textPrimary }]}>
                        {formatClockTime(c.startedAt)}
                      </Text>
                      {c.intensity || c.loggedByName ? (
                        <Text style={[styles.tdIntensity, { color: palette.activeAccent }]}>
                          {[c.intensity, c.loggedByName ? `by ${c.loggedByName}` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[styles.tdMetric, styles.colMid, { color: palette.textPrimary }]}>
                      {formatDurationShort(dur)}
                    </Text>
                    <Text style={[styles.tdMetric, styles.colMid, { color: palette.restAccent }]}>
                      {formatIntervalShort(interval)}
                    </Text>
                    <View style={styles.colChevron}>
                      <Ionicons name="chevron-forward" size={14} color={palette.textMuted} />
                    </View>
                  </View>
                  {c.note ? (
                    <Text
                      style={[styles.noteLine, { color: palette.textSecondary }]}
                      numberOfLines={2}
                    >
                      {c.note}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {/* Past sessions */}
      {archivedSessions.length > 0 ? (
        <View style={[styles.ruleSection, { borderTopColor: palette.hairline }]}>
          <Pressable
            style={styles.logHeaderRow}
            onPress={() => setShowArchived((v) => !v)}
            accessibilityRole="button"
          >
            <Text style={[styles.logHeading, { color: palette.textPrimary, fontFamily: styleSpec.displayFont }]}>
              Past sessions ({archivedSessions.length})
            </Text>
            <Ionicons
              name={showArchived ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={palette.textMuted}
            />
          </Pressable>
          {showArchived
            ? archivedSessions.map((session) => (
                <View
                  key={session.id}
                  style={[styles.archiveItem, { borderTopColor: palette.hairline }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                      {session.name}
                    </Text>
                    <Text style={[styles.rowSub, { color: palette.textMuted }]}>
                      {session.contractions.length} contractions · {formatDateTime(session.createdAt)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleShareArchived(session)}
                    hitSlop={8}
                    style={[styles.inlineActionBtn, { backgroundColor: palette.restSurface }]}
                    accessibilityRole="button"
                  >
                    <Ionicons name="share-outline" size={14} color={palette.restAccent} />
                    <Text style={[styles.inlineActionText, { color: palette.restAccent }]}>
                      Share
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      Alert.alert('Delete session?', `Remove ${session.name}?`, [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: () => deleteArchivedSession(session.id),
                        },
                      ])
                    }
                    hitSlop={8}
                    style={[styles.inlineActionBtn, { backgroundColor: palette.dangerSurface }]}
                    accessibilityRole="button"
                  >
                    <Ionicons name="trash-outline" size={14} color={palette.danger} />
                    <Text style={[styles.inlineActionText, { color: palette.danger }]}>
                      Delete
                    </Text>
                  </Pressable>
                </View>
              ))
            : null}
        </View>
      ) : null}

      {/* Calm medical note & care contact */}
      <View style={[styles.disclaimerBlock, { borderTopColor: palette.hairline }]}>
        <Text style={[styles.disclaimerCopy, { color: palette.textMuted }]}>
          {MEDICAL_DISCLAIMER}
        </Text>
        <Pressable
          onPress={onOpenCallModal}
          style={[styles.careLink, { backgroundColor: palette.activeSurface }]}
          accessibilityRole="button"
        >
          <Ionicons name="call-outline" size={16} color={palette.activeAccent} />
          <Text style={[styles.careLinkText, { color: palette.activeAccent }]}>
            Call care provider or emergency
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

const CriterionItem: React.FC<{
  met: boolean;
  label: string;
  palette: ReturnType<typeof useContractions>['palette'];
}> = ({ met, label, palette }) => (
  <View style={styles.criterion}>
    <Ionicons
      name={met ? 'checkmark-circle' : 'ellipse-outline'}
      size={13}
      color={met ? palette.restAccent : palette.textMuted}
    />
    <Text
      style={[
        styles.criterionText,
        { color: met ? palette.textPrimary : palette.textMuted },
      ]}
    >
      {label}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 34,
    gap: 22,
  },
  section: {
    gap: 12,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricBlock: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 36,
  },
  metricValue: {
    fontSize: 28,
    fontVariant: ['tabular-nums'],
  },
  metricCaption: {
    fontSize: 12,
  },
  patternStrip: {
    padding: 18,
    gap: 8,
  },
  patternHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  patternDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  patternHeading: {
    fontSize: 15,
    fontWeight: '600',
  },
  patternBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  criteriaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 4,
  },
  criterion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  criterionText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  ruleSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 16,
    gap: 12,
  },
  listActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  rowSub: {
    fontSize: 12,
    marginTop: 2,
  },
  exportStrip: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  exportTextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  exportLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  logHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logHeading: {
    fontSize: 17,
    fontWeight: '600',
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyCopy: {
    fontSize: 14,
    paddingVertical: 12,
  },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 8,
  },
  th: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  colStart: { flex: 1.3 },
  colMid: { flex: 1 },
  colChevron: { width: 20, alignItems: 'flex-end' },
  tableRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    gap: 4,
  },
  tableMain: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tdStart: {
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  tdIntensity: {
    fontSize: 11,
    textTransform: 'capitalize',
    marginTop: 2,
  },
  tdMetric: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  noteLine: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  archiveItem: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    gap: 8,
  },
  inlineActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  inlineActionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  disclaimerBlock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 18,
    gap: 14,
  },
  disclaimerCopy: {
    fontSize: 12,
    lineHeight: 18,
  },
  careLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 999,
  },
  careLinkText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
