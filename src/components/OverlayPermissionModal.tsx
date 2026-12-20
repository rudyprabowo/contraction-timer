import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useContractions } from '../context/ContractionContext';
import { requestOverlayPermission } from '../native/floatingOverlay';

interface OverlayPermissionModalProps {
  visible: boolean;
  mode: 'permission' | 'unsupported';
  onClose: () => void;
}

export const OverlayPermissionModal: React.FC<OverlayPermissionModalProps> = ({
  visible,
  mode,
  onClose,
}) => {
  const { palette } = useContractions();

  const handleOpenSettings = async () => {
    await requestOverlayPermission();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
          onPress={() => {}}
        >
          <View style={[styles.iconWrap, { backgroundColor: palette.restSurface }]}>
            <Ionicons name="layers-outline" size={26} color={palette.restAccent} />
          </View>

          <Text style={[styles.title, { color: palette.textPrimary }]}>
            {mode === 'permission'
              ? 'Floating Contraction Bubble'
              : 'Android Floating Bubble'}
          </Text>

          {mode === 'permission' ? (
            <>
              <Text style={[styles.body, { color: palette.textSecondary }]}>
                Allow &ldquo;Display over other apps&rdquo; so a small, draggable timer pill can sit above messages, breathing apps, or calls.
              </Text>
              <View style={[styles.infoBox, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
                <Text style={[styles.infoText, { color: palette.textSecondary }]}>
                  • Single tap starts or stops timing{'\n'}
                  • Live elapsed / rest timer in the pill{'\n'}
                  • Persistent notification for lock-screen access{'\n'}
                  • Drag to the bottom × anytime to hide
                </Text>
              </View>
              <Pressable
                style={[styles.primaryBtn, { backgroundColor: palette.restAccent }]}
                onPress={handleOpenSettings}
                accessibilityRole="button"
              >
                <Text style={[styles.primaryBtnText, { color: palette.onAccent }]}>
                  Open Permission Settings
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={[styles.body, { color: palette.textSecondary }]}>
                The system-wide floating overlay bubble runs on Android builds compiled with the included native module (not inside Expo Go or Web preview).
              </Text>
              <View style={[styles.infoBox, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
                <Text style={[styles.infoText, { color: palette.textSecondary }]}>
                  Everything else — timing, background-accurate timestamps, 5-1-1 tracking, editing, and summaries — works right here. Build with `npx expo prebuild --platform android` or EAS Build to enable the floating bubble.
                </Text>
              </View>
            </>
          )}

          <Pressable
            style={[styles.secondaryBtn, { borderColor: palette.border }]}
            onPress={onClose}
            accessibilityRole="button"
          >
            <Text style={[styles.secondaryBtnText, { color: palette.textPrimary }]}>
              {mode === 'permission' ? 'Not Now' : 'Got It'}
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 22,
    gap: 14,
    alignItems: 'center',
  },
  iconWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  infoBox: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  infoText: {
    fontSize: 14,
    lineHeight: 22,
  },
  primaryBtn: {
    width: '100%',
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryBtn: {
    width: '100%',
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
