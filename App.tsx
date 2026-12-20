import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';
import { ContractionProvider, useContractions } from './src/context/ContractionContext';
import { TimerScreen } from './src/screens/TimerScreen';
import { SummaryScreen } from './src/screens/SummaryScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { CallContactModal } from './src/components/CallContactModal';
import { OverlayPermissionModal } from './src/components/OverlayPermissionModal';
import { WaveLogo } from './src/components/WaveLogo';

type Tab = 'timer' | 'summary' | 'settings';

const AppShell: React.FC = () => {
  const [fontsLoaded, fontError] = useFonts(Ionicons.font);
  const {
    hydrated,
    palette,
    styleSpec,
    settings,
    overlaySupported,
    toggleOverlay,
    partnerRoom,
    syncStatus,
  } = useContractions();
  const [activeTab, setActiveTab] = useState<Tab>('timer');
  const [callModalVisible, setCallModalVisible] = useState(false);
  const [overlayModalState, setOverlayModalState] = useState<{
    visible: boolean;
    mode: 'permission' | 'unsupported';
  }>({ visible: false, mode: 'permission' });

  const handleOverlayToggle = async () => {
    const result = await toggleOverlay();
    if (result === 'needs_permission') {
      setOverlayModalState({ visible: true, mode: 'permission' });
    } else if (result === 'unsupported') {
      setOverlayModalState({ visible: true, mode: 'unsupported' });
    }
  };

  if (!hydrated || (!fontsLoaded && !fontError)) {
    return (
      <SafeAreaView style={[styles.loadingWrap, { backgroundColor: palette.bg }]}>
        <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />
        <WaveLogo size={52} />
        <ActivityIndicator color={palette.restAccent} size="small" style={{ marginTop: 18 }} />
      </SafeAreaView>
    );
  }

  const bubbleActive = settings.overlayEnabled && overlaySupported;
  const isFloatingNav = styleSpec.navVariant === 'floating-pill';

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.bg }]}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />

      {/* Calm, understated top header */}
      <View
        style={[
          styles.header,
          styleSpec.navVariant === 'ruled' && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: palette.hairline,
          },
          styleSpec.navVariant === 'hairline' && {
            borderBottomWidth: 1,
            borderBottomColor: palette.hairline,
          },
        ]}
      >
        <View style={styles.brandRow}>
          <WaveLogo size={28} />
          <Text
            style={[
              styles.brand,
              {
                color: palette.textPrimary,
                fontFamily: styleSpec.displayFont,
                fontWeight: styleSpec.titleWeight,
                letterSpacing: styleSpec.id === 'precision' ? 0.6 : -0.2,
              },
            ]}
          >
            {styleSpec.id === 'precision' ? 'CONTRACTION TIMER' : 'ContractionTimer'}
          </Text>
        </View>

        <View style={styles.headerActions}>
          {partnerRoom ? (
            <Pressable
              onPress={() => setActiveTab('settings')}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Partner sync status"
              style={({ pressed }) => [
                styles.headerActionBtn,
                { backgroundColor: palette.surface, opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <View
                style={[
                  styles.syncDot,
                  {
                    backgroundColor:
                      syncStatus === 'synced'
                        ? palette.restAccent
                        : syncStatus === 'error'
                        ? palette.danger
                        : palette.warning,
                  },
                ]}
              />
              <Ionicons name="people-outline" size={14} color={palette.textSecondary} />
              <Text style={[styles.headerActionLabel, { color: palette.textSecondary }]}>
                Sync
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={handleOverlayToggle}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Toggle floating overlay bubble"
            style={({ pressed }) => [
              styles.headerActionBtn,
              {
                backgroundColor: bubbleActive ? palette.restSurface : palette.surface,
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <Ionicons
              name={bubbleActive ? 'layers' : 'layers-outline'}
              size={15}
              color={bubbleActive ? palette.restAccent : palette.textSecondary}
            />
            <Text
              style={[
                styles.headerActionLabel,
                { color: bubbleActive ? palette.restAccent : palette.textSecondary },
              ]}
            >
              {bubbleActive ? 'Bubble On' : 'Bubble'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setCallModalVisible(true)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Call care provider or emergency"
            style={({ pressed }) => [
              styles.headerActionBtn,
              {
                backgroundColor: palette.activeSurface,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <Ionicons name="call-outline" size={14} color={palette.activeAccent} />
            <Text style={[styles.headerActionLabel, { color: palette.activeAccent }]}>
              Call
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Main screen canvas */}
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

      {/* Adaptive navigation bar */}
      <View
        style={[
          isFloatingNav ? styles.floatingNavOuter : styles.flatNavOuter,
          !isFloatingNav && {
            backgroundColor: palette.bg,
            borderTopWidth: styleSpec.navVariant === 'hairline' ? 1 : StyleSheet.hairlineWidth,
            borderTopColor: palette.hairline,
          },
        ]}
      >
        <View
          style={[
            isFloatingNav ? styles.floatingNavPill : styles.flatNavInner,
            isFloatingNav && {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <TabButton
            label="Timer"
            activeIcon="timer"
            inactiveIcon="timer-outline"
            active={activeTab === 'timer'}
            onPress={() => setActiveTab('timer')}
            palette={palette}
            styleSpec={styleSpec}
          />
          <TabButton
            label="Summary"
            activeIcon="stats-chart"
            inactiveIcon="stats-chart-outline"
            active={activeTab === 'summary'}
            onPress={() => setActiveTab('summary')}
            palette={palette}
            styleSpec={styleSpec}
          />
          <TabButton
            label="Settings"
            activeIcon="options"
            inactiveIcon="options-outline"
            active={activeTab === 'settings'}
            onPress={() => setActiveTab('settings')}
            palette={palette}
            styleSpec={styleSpec}
          />
        </View>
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
  styleSpec: ReturnType<typeof useContractions>['styleSpec'];
}> = ({ label, activeIcon, inactiveIcon, active, onPress, palette, styleSpec }) => {
  const isFloating = styleSpec.navVariant === 'floating-pill';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.tabBtn,
        isFloating && active && { backgroundColor: palette.elevated },
        { opacity: pressed ? 0.72 : 1 },
      ]}
    >
      <Ionicons
        name={active ? activeIcon : inactiveIcon}
        size={isFloating ? 19 : 20}
        color={active ? palette.textPrimary : palette.textMuted}
      />
      <Text
        style={[
          styles.tabLabel,
          {
            color: active ? palette.textPrimary : palette.textMuted,
            fontFamily: styleSpec.displayFont,
            fontWeight: active ? '600' : '400',
            textTransform: styleSpec.uppercaseLabels ? 'uppercase' : 'none',
            letterSpacing: styleSpec.uppercaseLabels ? 0.8 : 0.1,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
};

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
    paddingHorizontal: 22,
    paddingVertical: 14,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brand: {
    fontSize: 17,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
    minHeight: 34,
    borderRadius: 999,
  },
  headerActionLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  body: {
    flex: 1,
  },
  floatingNavOuter: {
    paddingHorizontal: 26,
    paddingTop: 4,
    paddingBottom: 14,
  },
  floatingNavPill: {
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    gap: 4,
  },
  flatNavOuter: {
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 6,
  },
  flatNavInner: {
    flexDirection: 'row',
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    minHeight: 46,
    gap: 6,
  },
  tabLabel: {
    fontSize: 12,
  },
});
