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
import { PATTERN_PRESETS, PatternRuleId } from '../types/contraction';

interface SettingsScreenProps {
  onOpenOverlayModal: (mode: 'permission' | 'unsupported') => void;
}

const PRESET_ORDER: PatternRuleId[] = ['5-1-1', '4-1-1', '3-1-1', 'custom'];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onOpenOverlayModal }) => {
  const {
    settings,
    palette,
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

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Floating Overlay */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.rowBetween}>
          <View style={styles.titleRow}>
            <Ionicons name="layers-outline" size={20} color={palette.restAccent} />
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
              Floating Overlay Bubble
            </Text>
          </View>
          <Switch
            value={settings.overlayEnabled && overlaySupported}
            onValueChange={handleOverlayToggle}
            trackColor={{ false: palette.elevated, true: palette.restAccent }}
            thumbColor="#FFFFFF"
          />
        </View>
        <Text style={[styles.helperText, { color: palette.textSecondary }]}>
          {overlaySupported
            ? overlayPermissionGranted
              ? 'Permission granted. Show a draggable Start/Stop pill above other apps with a persistent lock-screen notification.'
              : 'Requires Android "Display over other apps" permission so the timer bubble can float above other apps.'
            : 'Available in Android builds compiled with the native module (not in Expo Go or Web preview).'}
        </Text>
        <Pressable
          style={[styles.secondaryBtn, { borderColor: palette.border, backgroundColor: palette.elevated }]}
          onPress={() => onOpenOverlayModal(overlaySupported ? 'permission' : 'unsupported')}
          accessibilityRole="button"
        >
          <Text style={[styles.secondaryBtnText, { color: palette.textPrimary }]}>
            {overlaySupported ? 'Overlay Permission Details' : 'How to Enable on Android'}
          </Text>
        </Pressable>
      </View>

      {/* Pattern Rule */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Labor Pattern Rule</Text>
        <Text style={[styles.helperText, { color: palette.textSecondary }]}>
          Choose the guideline your OB/GYN or midwife recommended.
        </Text>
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
                    backgroundColor: active ? palette.restSurface : palette.elevated,
                    borderColor: active ? palette.restAccent : palette.border,
                  },
                ]}
                onPress={() => selectPreset(id)}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.presetChipText,
                    { color: active ? palette.restAccent : palette.textPrimary },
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
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                Interval (min)
              </Text>
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: palette.elevated, borderColor: palette.border, color: palette.textPrimary },
                ]}
                keyboardType="number-pad"
                value={customInterval}
                onChangeText={(v) => updateCustomRule('interval', v)}
              />
            </View>
            <View style={styles.customField}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                Duration (sec)
              </Text>
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: palette.elevated, borderColor: palette.border, color: palette.textPrimary },
                ]}
                keyboardType="number-pad"
                value={customDuration}
                onChangeText={(v) => updateCustomRule('duration', v)}
              />
            </View>
            <View style={styles.customField}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                Window (min)
              </Text>
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: palette.elevated, borderColor: palette.border, color: palette.textPrimary },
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
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Care Contacts</Text>
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
            OB / Midwife / Triage Label
          </Text>
          <TextInput
            style={[
              styles.input,
              { backgroundColor: palette.elevated, borderColor: palette.border, color: palette.textPrimary },
            ]}
            value={settings.careContact.providerName}
            onChangeText={(providerName) =>
              updateSettings({ careContact: { ...settings.careContact, providerName } })
            }
            placeholder="e.g., Dr. Lin / Labor Triage"
            placeholderTextColor={palette.textSecondary}
          />
        </View>
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
            Care Provider Phone
          </Text>
          <TextInput
            style={[
              styles.input,
              { backgroundColor: palette.elevated, borderColor: palette.border, color: palette.textPrimary },
            ]}
            value={settings.careContact.providerPhone}
            onChangeText={(providerPhone) =>
              updateSettings({ careContact: { ...settings.careContact, providerPhone } })
            }
            placeholder="Enter phone number"
            placeholderTextColor={palette.textSecondary}
            keyboardType="phone-pad"
          />
        </View>
        <View style={styles.customGrid}>
          <View style={[styles.customField, { flex: 1.2 }]}>
            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Emergency Label
            </Text>
            <TextInput
              style={[
                styles.input,
                { backgroundColor: palette.elevated, borderColor: palette.border, color: palette.textPrimary },
              ]}
              value={settings.careContact.emergencyLabel}
              onChangeText={(emergencyLabel) =>
                updateSettings({ careContact: { ...settings.careContact, emergencyLabel } })
              }
            />
          </View>
          <View style={[styles.customField, { flex: 1 }]}>
            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Emergency Phone
            </Text>
            <TextInput
              style={[
                styles.input,
                { backgroundColor: palette.elevated, borderColor: palette.border, color: palette.textPrimary },
              ]}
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
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Appearance & Comfort</Text>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.switchLabel, { color: palette.textPrimary }]}>Dark Mode</Text>
            <Text style={[styles.helperText, { color: palette.textSecondary }]}>
              Dim-room friendly charcoal palette
            </Text>
          </View>
          <Switch
            value={settings.themeMode === 'dark'}
            onValueChange={(dark) => updateSettings({ themeMode: dark ? 'dark' : 'light' })}
            trackColor={{ false: palette.elevated, true: palette.restAccent }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={[styles.switchRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border, paddingTop: 12 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.switchLabel, { color: palette.textPrimary }]}>
              Keep Screen Awake
            </Text>
            <Text style={[styles.helperText, { color: palette.textSecondary }]}>
              Prevents dimming while timing an active contraction
            </Text>
          </View>
          <Switch
            value={settings.keepAwake}
            onValueChange={(keepAwake) => updateSettings({ keepAwake })}
            trackColor={{ false: palette.elevated, true: palette.restAccent }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={[styles.switchRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border, paddingTop: 12 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.switchLabel, { color: palette.textPrimary }]}>
              Haptic Feedback
            </Text>
            <Text style={[styles.helperText, { color: palette.textSecondary }]}>
              Gentle vibration when starting or stopping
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
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  helperText: {
    fontSize: 13,
    lineHeight: 19,
  },
  secondaryBtn: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipText: {
    fontSize: 14,
    fontWeight: '700',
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
    fontWeight: '600',
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 46,
    fontSize: 15,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  switchLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
});
