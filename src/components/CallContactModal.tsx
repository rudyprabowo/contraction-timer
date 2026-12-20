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
  const { palette, settings } = useContractions();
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
          style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
          onPress={() => {}}
        >
          <View style={styles.headerRow}>
            <View style={[styles.iconBadge, { backgroundColor: palette.activeSurface }]}>
              <Ionicons name="call" size={20} color={palette.activeAccent} />
            </View>
            <Text style={[styles.title, { color: palette.textPrimary }]}>Care Contacts</Text>
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close care contacts"
            >
              <Ionicons name="close" size={24} color={palette.textSecondary} />
            </Pressable>
          </View>

          <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
            Confirm before placing a call so you never dial by accident.
          </Text>

          <Pressable
            style={[
              styles.contactBtn,
              {
                backgroundColor: providerPhone.trim()
                  ? palette.restSurface
                  : palette.elevated,
                borderColor: providerPhone.trim() ? palette.restAccent : palette.border,
              },
            ]}
            onPress={() => dial(providerName || 'Care Provider', providerPhone)}
            accessibilityRole="button"
          >
            <View style={styles.contactTextWrap}>
              <Text style={[styles.contactLabel, { color: palette.textPrimary }]}>
                {providerName.trim() || 'OB / Midwife / Triage'}
              </Text>
              <Text style={[styles.contactPhone, { color: palette.textSecondary }]}>
                {providerPhone.trim() ? providerPhone : 'Tap to add phone number in Settings'}
              </Text>
            </View>
            <Ionicons
              name={providerPhone.trim() ? 'call-outline' : 'settings-outline'}
              size={22}
              color={providerPhone.trim() ? palette.restAccent : palette.textSecondary}
            />
          </Pressable>

          <Pressable
            style={[
              styles.contactBtn,
              {
                backgroundColor: palette.dangerSurface,
                borderColor: palette.danger,
              },
            ]}
            onPress={() => dial(emergencyLabel || 'Emergency', emergencyPhone)}
            accessibilityRole="button"
          >
            <View style={styles.contactTextWrap}>
              <Text style={[styles.contactLabel, { color: palette.textPrimary }]}>
                {emergencyLabel.trim() || 'Emergency'}
              </Text>
              <Text style={[styles.contactPhone, { color: palette.textSecondary }]}>
                {emergencyPhone.trim() ? emergencyPhone : 'Tap to set number in Settings'}
              </Text>
            </View>
            <Ionicons name="warning-outline" size={22} color={palette.danger} />
          </Pressable>

          <Text style={[styles.disclaimer, { color: palette.textSecondary }]}>
            Trust your instincts. If you have bleeding, reduced movement, severe pain, or feel unsure, reach out to your care team right away.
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
    padding: 20,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  contactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 62,
  },
  contactTextWrap: {
    flex: 1,
    gap: 2,
  },
  contactLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  contactPhone: {
    fontSize: 14,
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 2,
  },
});
