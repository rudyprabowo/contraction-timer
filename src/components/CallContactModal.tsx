import React from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useContractions } from '../context/ContractionContext';

interface CallContactModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}

export const CallContactModal: React.FC<CallContactModalProps> = ({
  visible,
  onClose,
  onOpenSettings,
}) => {
  const { palette, styleSpec, settings } = useContractions();
  const { providerName, providerPhone, emergencyLabel, emergencyPhone } = settings.careContact;

  const dial = async (label: string, phone: string) => {
    const cleaned = phone.trim().replace(/[^\d+*#]/g, '');
    if (!cleaned) {
      onClose();
      onOpenSettings();
      return;
    }
    const url = `tel:${cleaned}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        Alert.alert('Cannot place call', `Please dial ${phone} from your phone app.`);
        return;
      }
      await Linking.openURL(url);
      onClose();
    } catch {
      Alert.alert('Cannot place call', `Please dial ${label} (${phone}) directly.`);
    }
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
          <View style={styles.headerRow}>
            <Text
              style={[
                styles.title,
                { color: palette.textPrimary, fontFamily: styleSpec.displayFont },
              ]}
            >
              Care contacts
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close care contacts"
            >
              <Ionicons name="close" size={22} color={palette.textSecondary} />
            </Pressable>
          </View>

          <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
            Confirm before placing a call so you never dial by accident.
          </Text>

          <Pressable
            style={[
              styles.contactRow,
              {
                backgroundColor: providerPhone.trim() ? palette.restSurface : palette.elevated,
              },
            ]}
            onPress={() => dial(providerName || 'Care Provider', providerPhone)}
            accessibilityRole="button"
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.contactLabel, { color: palette.textPrimary }]}>
                {providerName.trim() || 'OB / Midwife / Triage'}
              </Text>
              <Text style={[styles.contactPhone, { color: palette.textSecondary }]}>
                {providerPhone.trim() ? providerPhone : 'Add number in Settings'}
              </Text>
            </View>
            <Ionicons
              name={providerPhone.trim() ? 'call-outline' : 'options-outline'}
              size={20}
              color={providerPhone.trim() ? palette.restAccent : palette.textSecondary}
            />
          </Pressable>

          <Pressable
            style={[styles.contactRow, { backgroundColor: palette.dangerSurface }]}
            onPress={() => dial(emergencyLabel || 'Emergency', emergencyPhone)}
            accessibilityRole="button"
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.contactLabel, { color: palette.textPrimary }]}>
                {emergencyLabel.trim() || 'Emergency'}
              </Text>
              <Text style={[styles.contactPhone, { color: palette.textSecondary }]}>
                {emergencyPhone.trim() ? emergencyPhone : 'Set number in Settings'}
              </Text>
            </View>
            <Ionicons name="alert-circle-outline" size={20} color={palette.danger} />
          </Pressable>

          <Text style={[styles.disclaimer, { color: palette.textMuted }]}>
            Trust your instincts. If you notice bleeding, reduced movement, or severe pain, reach out right away.
          </Text>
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
    padding: 22,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 62,
  },
  contactLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  contactPhone: {
    fontSize: 13,
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 4,
  },
});
