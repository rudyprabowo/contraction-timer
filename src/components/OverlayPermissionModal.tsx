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
  const { palette, styleSpec } = useContractions();

  const handleOpenSettings = async () => {
    await requestOverlayPermission();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.card,
            {
              backgroundColor: palette.surface,
              borderRadius: Math.max(18, styleSpec.sectionRadius),
            },
          ]}
          onPress={() => {}}
        >
          <View style={[styles.iconWrap, { backgroundColor: palette.restSurface }]}>
            <Ionicons name="layers-outline" size={24} color={palette.restAccent} />
          </View>

          <Text
            style={[
              styles.title,
              { color: palette.textPrimary, fontFamily: styleSpec.displayFont },
            ]}
          >
            {mode === 'permission' ? 'Floating timer bubble' : 'Android floating bubble'}
          </Text>

          {mode === 'permission' ? (
            <>
              <Text style={[styles.body, { color: palette.textSecondary }]}>
                Allow &ldquo;Display over other apps&rdquo; so a compact timer pill can float above other apps while you rest or message.
              </Text>
              <View style={[styles.infoBox, { backgroundColor: palette.elevated }]}>
                <Text style={[styles.infoText, { color: palette.textSecondary }]}>
                  • Tap the pill once to start or stop{'\n'}
                  • Live elapsed and rest timer{'\n'}
                  • Persistent notification for lock screen{'\n'}
                  • Drag directly onto the × circle to close
                </Text>
              </View>
              <Pressable
                style={[styles.primaryBtn, { backgroundColor: palette.restAccent }]}
                onPress={handleOpenSettings}
                accessibilityRole="button"
              >
                <Text style={[styles.primaryBtnText, { color: palette.onAccent }]}>
                  Open permission settings
                </Text>
              </Pressable>
            </>
          ) : (
            <Text style={[styles.body, { color: palette.textSecondary }]}>
              The system-wide floating bubble runs in compiled Android APK builds with the included native module. All other timing, summary, and export features work here.
            </Text>
          )}

          <Pressable
            style={[styles.secondaryBtn, { backgroundColor: palette.elevated }]}
            onPress={onClose}
            accessibilityRole="button"
          >
            <Text style={[styles.secondaryBtnText, { color: palette.textPrimary }]}>
              {mode === 'permission' ? 'Not now' : 'Got it'}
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
    padding: 24,
  },
  card: {
    padding: 24,
    gap: 14,
    alignItems: 'center',
  },
  iconWrap: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  infoBox: {
    width: '100%',
    borderRadius: 14,
    padding: 14,
  },
  infoText: {
    fontSize: 13,
    lineHeight: 21,
  },
  primaryBtn: {
    width: '100%',
    minHeight: 50,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryBtn: {
    width: '100%',
    minHeight: 46,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
