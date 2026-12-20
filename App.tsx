import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { ContractionProvider, useContractions } from './src/context/ContractionContext';
import { TimerScreen } from './src/screens/TimerScreen';
import { SummaryScreen } from './src/screens/SummaryScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { CallContactModal } from './src/components/CallContactModal';
import { OverlayPermissionModal } from './src/components/OverlayPermissionModal';

type Tab = 'timer' | 'summary' | 'settings';

const AppShell: React.FC = () => {
  const { hydrated, palette, settings, overlaySupported, toggleOverlay } = useContractions();
  const [activeTab, setActiveTab] = useState<Tab>('timer');
  const [callModalVisible, setCallModalVisible] = useState(false);
  const [overlayModalState, setOverlayModalState] = useState<{
    visible: boolean;
    mode: 'permission' | 'unsupported';
  }>({ visible: false, mode: 'permission' });

  const handleOverlayPill = async () => {
    const result = await toggleOverlay();
    if (result === 'needs_permission') {
      setOverlayModalState({ visible: true, mode: 'permission' });
    } else if (result === 'unsupported') {
      setOverlayModalState({ visible: true, mode: 'unsupported' });
    }
  };

  if (!hydrated) {
    return (
      <SafeAreaView style={[styles.loadingWrap, { backgroundColor: palette.bg }]}>
        <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />
        <ActivityIndicator color={palette.restAccent} size="large" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.bg }]}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />

      {/* Top header */}
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <Text style={[styles.brand, { color: palette.textPrimary }]}>ContractionTimer</Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={handleOverlayPill}
            accessibilityRole="button"
            accessibilityLabel="Toggle floating overlay bubble"
            style={[
              styles.headerPill,
              {
                backgroundColor:
                  settings.overlayEnabled && overlaySupported
                    ? palette.restSurface
                    : palette.elevated,
                borderColor:
                  settings.overlayEnabled && overlaySupported
                    ? palette.restAccent
                    : palette.border,
              },
            ]}
          >
            <Ionicons
              name="layers-outline"
              size={16}
              color={
                settings.overlayEnabled && overlaySupported
                  ? palette.restAccent
                  : palette.textSecondary
              }
            />
            <Text
              style={[
                styles.headerPillText,
                {
                  color:
                    settings.overlayEnabled && overlaySupported
                      ? palette.restAccent
                      : palette.textSecondary,
                },
              ]}
            >
              Bubble
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setCallModalVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Call care provider or emergency"
            style={[
              styles.callIconBtn,
              {
                backgroundColor: palette.activeSurface,
                borderColor: palette.activeAccent,
              },
            ]}
          >
            <Ionicons name="call" size={18} color={palette.activeAccent} />
          </Pressable>
        </View>
      </View>

      {/* Main screen content */}
      <View style={styles.body}>
        {activeTab === 'timer' ? (
          <TimerScreen onOpenSummary={() => setActiveTab('summary')} />
        ) : activeTab === 'summary' ? (
          <SummaryScreen onOpenCallModal={() => setCallModalVisible(true)} />
        ) : (
          <SettingsScreen
            onOpenOverlayModal={(mode) => setOverlayModalState({ visible: true, mode })}
          />
        )}
      </View>

      {/* Clean 3-tab bottom bar */}
      <View
        style={[
          styles.tabBar,
          { backgroundColor: palette.surface, borderTopColor: palette.border },
        ]}
      >
        <TabButton
          label="Timer"
          activeIcon="radio-button-on"
          inactiveIcon="radio-button-off"
          active={activeTab === 'timer'}
          onPress={() => setActiveTab('timer')}
          palette={palette}
        />
        <TabButton
          label="Summary"
          activeIcon="stats-chart"
          inactiveIcon="stats-chart-outline"
          active={activeTab === 'summary'}
          onPress={() => setActiveTab('summary')}
          palette={palette}
        />
        <TabButton
          label="Settings"
          activeIcon="settings"
          inactiveIcon="settings-outline"
          active={activeTab === 'settings'}
          onPress={() => setActiveTab('settings')}
          palette={palette}
        />
      </View>

      <CallContactModal
        visible={callModalVisible}
        onClose={() => setCallModalVisible(false)}
        onOpenSettings={() => setActiveTab('settings')}
      />
      <OverlayPermissionModal
        visible={overlayModalState.visible}
        mode={overlayModalState.mode}
        onClose={() => setOverlayModalState((prev) => ({ ...prev, visible: false }))}
      />
    </SafeAreaView>
  );
};

const TabButton: React.FC<{
  label: string;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
  active: boolean;
  onPress: () => void;
  palette: ReturnType<typeof useContractions>['palette'];
}> = ({ label, activeIcon, inactiveIcon, active, onPress, palette }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="tab"
    accessibilityState={{ selected: active }}
    style={styles.tabBtn}
  >
    <Ionicons
      name={active ? activeIcon : inactiveIcon}
      size={22}
      color={active ? palette.restAccent : palette.textSecondary}
    />
    <Text
      style={[
        styles.tabLabel,
        {
          color: active ? palette.restAccent : palette.textSecondary,
          fontWeight: active ? '700' : '500',
        },
      ]}
    >
      {label}
    </Text>
  </Pressable>
);

export default function App() {
  return (
    <SafeAreaProvider>
      <ContractionProvider>
        <AppShell />
      </ContractionProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brand: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 38,
  },
  headerPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  callIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    minHeight: 62,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    gap: 3,
  },
  tabLabel: {
    fontSize: 12,
  },
});
