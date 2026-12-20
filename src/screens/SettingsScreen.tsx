import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useContractions } from '../context/ContractionContext';
import { PATTERN_PRESETS, PatternRuleId, VisualStyle } from '../types/contraction';
import { VISUAL_STYLE_ORDER, VISUAL_STYLES } from '../theme/designSystem';

interface SettingsScreenProps {
  onOpenOverlayModal: (mode: 'permission' | 'unsupported') => void;
}

const PRESET_ORDER: PatternRuleId[] = ['5-1-1', '4-1-1', '3-1-1', 'custom'];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onOpenOverlayModal }) => {
  const {
    settings,
    palette,
    styleSpec,
    overlaySupported,
    overlayPermissionGranted,
    updateSettings,
    toggleOverlay,
  } = useContractions();

  const [customInterval, setCustomInterval] = useState(
    String(settings.patternRule.intervalMinutes)
  );
  const [customDuration, setCustomDuration] = useState(
    String(settings.patternRule.durationSeconds)
  );
  const [customWindow, setCustomWindow] = useState(
    String(settings.patternRule.windowMinutes)
  );

  const handleOverlayToggle = async () => {
    const result = await toggleOverlay();
    if (result === 'needs_permission') {
      onOpenOverlayModal('permission');
    } else if (result === 'unsupported') {
      onOpenOverlayModal('unsupported');
    }
  };

  const selectVisualStyle = (visualStyle: VisualStyle) => {
    updateSettings({ visualStyle });
  };

  const selectPreset = (id: PatternRuleId) => {
    if (id === 'custom') {
      const interval = Math.max(1, Number(customInterval) || 5);
      const duration = Math.max(10, Number(customDuration) || 60);
      const windowMin = Math.max(15, Number(customWindow) || 60);
      updateSettings({
        patternRule: {
          id: 'custom',
          label: 'Custom',
          intervalMinutes: interval,
          durationSeconds: duration,
          windowMinutes: windowMin,
        },
      });
    } else {
      const preset = PATTERN_PRESETS[id];
      setCustomInterval(String(preset.intervalMinutes));
      setCustomDuration(String(preset.durationSeconds));
      setCustomWindow(String(preset.windowMinutes));
      updateSettings({ patternRule: preset });
    }
  };

  const updateCustomRule = (field: 'interval' | 'duration' | 'window', raw: string) => {
    const digits = raw.replace(/[^\d]/g, '');
    if (field === 'interval') setCustomInterval(digits);
    if (field === 'duration') setCustomDuration(digits);
    if (field === 'window') setCustomWindow(digits);

    const intervalMinutes = Math.max(
      1,
      Number(field === 'interval' ? digits : customInterval) || 5
    );
    const durationSeconds = Math.max(
      10,
      Number(field === 'duration' ? digits : customDuration) || 60
    );
    const windowMinutes = Math.max(
      15,
      Number(field === 'window' ? digits : customWindow) || 60
    );
    updateSettings({
      patternRule: {
        id: 'custom',
        label: 'Custom',
        intervalMinutes,
        durationSeconds,
        windowMinutes,
      },
    });
  };

  const sectionHeadingStyle = [
    styles.sectionTitle,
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
      {/* Visual Style Switcher */}
      <View style={styles.section}>
        <Text style={sectionHeadingStyle}>Visual style</Text>
        <View style={styles.styleList}>
          {VISUAL_STYLE_ORDER.map((id) => {
            const spec = VISUAL_STYLES[id];
            const selected = settings.visualStyle === id;
            return (
              <Pressable
                key={id}
                onPress={() => selectVisualStyle(id)}
                style={[
                  styles.styleOption,
                  {
                    backgroundColor: selected ? palette.surface : 'transparent',
                    borderRadius: Math.max(12, styleSpec.sectionRadius),
                    borderColor: selected ? palette.restAccent : palette.hairline,
                  },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <View style={{ flex: 1, gap: 3 }}>
                  <Text
                    style={[
                      styles.styleName,
                      {
                        color: palette.textPrimary,
                        fontFamily: spec.displayFont,
                        fontWeight: selected ? '700' : '500',
                      },
                    ]}
                  >
                    {spec.name}
                  </Text>
                  <Text style={[styles.styleTagline, { color: palette.textSecondary }]}>
                    {spec.tagline}
                  </Text>
                </View>
                <Ionicons
                  name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={20}
                  color={selected ? palette.restAccent : palette.textMuted}
                />
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Floating Overlay */}
      <View style={[styles.section, styles.divided, { borderTopColor: palette.hairline }]}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.itemLabel, { color: palette.textPrimary }]}>
              Floating overlay bubble
            </Text>
            <Text style={[styles.itemHelper, { color: palette.textSecondary }]}>
              {overlaySupported
                ? overlayPermissionGranted
                  ? 'Drag onto the × circle to dismiss · tap pill to start or stop'
                  : 'Needs "Display over other apps" permission on Android'
                : 'Active in compiled Android APK builds'}
            </Text>
          </View>
          <Switch
            value={settings.overlayEnabled && overlaySupported}
            onValueChange={handleOverlayToggle}
            trackColor={{ false: palette.elevated, true: palette.restAccent }}
            thumbColor="#FFFFFF"
          />
        </View>
        <Pressable
          onPress={() => onOpenOverlayModal(overlaySupported ? 'permission' : 'unsupported')}
          style={styles.textLinkRow}
          accessibilityRole="button"
        >
          <Text style={[styles.textLink, { color: palette.restAccent }]}>
            {overlaySupported ? 'Permission details' : 'How to enable on Android'}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={palette.restAccent} />
        </Pressable>
      </View>

      {/* Labor Pattern Rule */}
      <View style={[styles.section, styles.divided, { borderTopColor: palette.hairline }]}>
        <Text style={sectionHeadingStyle}>Pattern guideline</Text>
        <View style={styles.presetRow}>
          {PRESET_ORDER.map((id) => {
            const active = settings.patternRule.id === id;
            const label = id === 'custom' ? 'Custom' : id;
            return (
              <Pressable
                key={id}
                style={[
                  styles.presetChip,
                  {
                    backgroundColor: active ? palette.restSurface : 'transparent',
                    borderColor: active ? palette.restAccent : palette.hairline,
                  },
                ]}
                onPress={() => selectPreset(id)}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.presetText,
                    { color: active ? palette.restAccent : palette.textSecondary },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {settings.patternRule.id === 'custom' ? (
          <View style={styles.customGrid}>
            <View style={styles.customField}>
              <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Interval (min)</Text>
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: palette.surface, color: palette.textPrimary },
                ]}
                keyboardType="number-pad"
                value={customInterval}
                onChangeText={(v) => updateCustomRule('interval', v)}
              />
            </View>
            <View style={styles.customField}>
              <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Length (sec)</Text>
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: palette.surface, color: palette.textPrimary },
                ]}
                keyboardType="number-pad"
                value={customDuration}
                onChangeText={(v) => updateCustomRule('duration', v)}
              />
            </View>
            <View style={styles.customField}>
              <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Window (min)</Text>
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: palette.surface, color: palette.textPrimary },
                ]}
                keyboardType="number-pad"
                value={customWindow}
                onChangeText={(v) => updateCustomRule('window', v)}
              />
            </View>
          </View>
        ) : null}
      </View>

      {/* Care Contacts */}
      <View style={[styles.section, styles.divided, { borderTopColor: palette.hairline }]}>
        <Text style={sectionHeadingStyle}>Care contacts</Text>
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>
            OB / Midwife / Triage
          </Text>
          <TextInput
            style={[styles.input, { backgroundColor: palette.surface, color: palette.textPrimary }]}
            value={settings.careContact.providerName}
            onChangeText={(providerName) =>
              updateSettings({ careContact: { ...settings.careContact, providerName } })
            }
            placeholder="e.g., Dr. Lin / Labor Triage"
            placeholderTextColor={palette.textMuted}
          />
        </View>
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Provider phone</Text>
          <TextInput
            style={[styles.input, { backgroundColor: palette.surface, color: palette.textPrimary }]}
            value={settings.careContact.providerPhone}
            onChangeText={(providerPhone) =>
              updateSettings({ careContact: { ...settings.careContact, providerPhone } })
            }
            placeholder="Phone number"
            placeholderTextColor={palette.textMuted}
            keyboardType="phone-pad"
          />
        </View>
        <View style={styles.customGrid}>
          <View style={[styles.customField, { flex: 1.2 }]}>
            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Emergency label</Text>
            <TextInput
              style={[styles.input, { backgroundColor: palette.surface, color: palette.textPrimary }]}
              value={settings.careContact.emergencyLabel}
              onChangeText={(emergencyLabel) =>
                updateSettings({ careContact: { ...settings.careContact, emergencyLabel } })
              }
            />
          </View>
          <View style={[styles.customField, { flex: 1 }]}>
            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Number</Text>
            <TextInput
              style={[styles.input, { backgroundColor: palette.surface, color: palette.textPrimary }]}
              value={settings.careContact.emergencyPhone}
              onChangeText={(emergencyPhone) =>
                updateSettings({ careContact: { ...settings.careContact, emergencyPhone } })
              }
              keyboardType="phone-pad"
            />
          </View>
        </View>
      </View>

      {/* Appearance & Comfort */}
      <View style={[styles.section, styles.divided, { borderTopColor: palette.hairline }]}>
        <Text style={sectionHeadingStyle}>Comfort</Text>

        <View style={styles.switchRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.itemLabel, { color: palette.textPrimary }]}>Dark mode</Text>
            <Text style={[styles.itemHelper, { color: palette.textSecondary }]}>
              Dim-room friendly contrast
            </Text>
          </View>
          <Switch
            value={settings.themeMode === 'dark'}
            onValueChange={(dark) => updateSettings({ themeMode: dark ? 'dark' : 'light' })}
            trackColor={{ false: palette.elevated, true: palette.restAccent }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={[styles.switchRow, styles.subDivider, { borderTopColor: palette.hairline }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.itemLabel, { color: palette.textPrimary }]}>
              Keep screen awake
            </Text>
            <Text style={[styles.itemHelper, { color: palette.textSecondary }]}>
              Stay lit while timing a contraction
            </Text>
          </View>
          <Switch
            value={settings.keepAwake}
            onValueChange={(keepAwake) => updateSettings({ keepAwake })}
            trackColor={{ false: palette.elevated, true: palette.restAccent }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={[styles.switchRow, styles.subDivider, { borderTopColor: palette.hairline }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.itemLabel, { color: palette.textPrimary }]}>
              Haptic feedback
            </Text>
            <Text style={[styles.itemHelper, { color: palette.textSecondary }]}>
              Gentle pulse on start and stop
            </Text>
          </View>
          <Switch
            value={settings.hapticsEnabled}
            onValueChange={(hapticsEnabled) => updateSettings({ hapticsEnabled })}
            trackColor={{ false: palette.elevated, true: palette.restAccent }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 36,
    gap: 22,
  },
  section: {
    gap: 12,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 20,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  styleList: {
    gap: 8,
  },
  styleOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  styleName: {
    fontSize: 16,
  },
  styleTagline: {
    fontSize: 12,
    lineHeight: 17,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  subDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
  },
  itemLabel: {
    fontSize: 15,
    fontWeight: '500',
  },
  itemHelper: {
    fontSize: 12,
    lineHeight: 17,
  },
  textLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  textLink: {
    fontSize: 13,
    fontWeight: '600',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetChip: {
    flex: 1,
    minHeight: 42,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: {
    fontSize: 13,
    fontWeight: '600',
  },
  customGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  customField: {
    flex: 1,
    gap: 6,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  input: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 46,
    fontSize: 15,
  },
});
