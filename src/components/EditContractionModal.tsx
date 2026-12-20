import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useContractions } from '../context/ContractionContext';
import { Contraction, Intensity } from '../types/contraction';
import {
  formatClockTime,
  formatDurationShort,
  getContractionDurationSec,
} from '../utils/contractionMath';

interface EditContractionModalProps {
  contraction: Contraction | null;
  onClose: () => void;
}

const INTENSITIES: { value: Intensity; label: string }[] = [
  { value: 'mild', label: 'Mild' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'strong', label: 'Strong' },
];

export const EditContractionModal: React.FC<EditContractionModalProps> = ({
  contraction,
  onClose,
}) => {
  const { palette, updateContraction, deleteContraction } = useContractions();
  const [durationSec, setDurationSec] = useState(0);
  const [startOffsetMin, setStartOffsetMin] = useState(0);
  const [intensity, setIntensity] = useState<Intensity | undefined>(undefined);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (contraction) {
      setDurationSec(getContractionDurationSec(contraction.startedAt, contraction.endedAt));
      setStartOffsetMin(0);
      setIntensity(contraction.intensity);
      setNote(contraction.note ?? '');
    }
  }, [contraction]);

  if (!contraction) {
    return null;
  }

  const adjustedStart = contraction.startedAt + startOffsetMin * 60 * 1000;
  const adjustedEnd = adjustedStart + Math.max(1, durationSec) * 1000;

  const handleSave = () => {
    updateContraction(contraction.id, {
      startedAt: adjustedStart,
      endedAt: adjustedEnd,
      intensity,
      note: note.trim(),
    });
    onClose();
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete contraction?',
      `Remove the contraction logged at ${formatClockTime(contraction.startedAt)}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteContraction(contraction.id);
            onClose();
          },
        },
      ]
    );
  };

  return (
    <Modal visible={contraction !== null} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[styles.sheet, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: palette.textPrimary }]}>Edit Contraction</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close editor">
              <Ionicons name="close" size={24} color={palette.textSecondary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <View style={[styles.controlBox, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Start Time</Text>
              <View style={styles.stepperRow}>
                <Pressable
                  style={[styles.stepBtn, { borderColor: palette.border, backgroundColor: palette.surface }]}
                  onPress={() => setStartOffsetMin((v) => v - 1)}
                >
                  <Text style={[styles.stepBtnText, { color: palette.textPrimary }]}>-1m</Text>
                </Pressable>
                <Text style={[styles.valueText, { color: palette.textPrimary }]}>
                  {formatClockTime(adjustedStart)}
                </Text>
                <Pressable
                  style={[styles.stepBtn, { borderColor: palette.border, backgroundColor: palette.surface }]}
                  onPress={() => setStartOffsetMin((v) => v + 1)}
                >
                  <Text style={[styles.stepBtnText, { color: palette.textPrimary }]}>+1m</Text>
                </Pressable>
              </View>
            </View>

            <View style={[styles.controlBox, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Duration</Text>
              <View style={styles.stepperRow}>
                <Pressable
                  style={[styles.stepBtn, { borderColor: palette.border, backgroundColor: palette.surface }]}
                  onPress={() => setDurationSec((v) => Math.max(1, v - 5))}
                >
                  <Text style={[styles.stepBtnText, { color: palette.textPrimary }]}>-5s</Text>
                </Pressable>
                <Text style={[styles.valueText, { color: palette.textPrimary }]}>
                  {formatDurationShort(durationSec)}
                </Text>
                <Pressable
                  style={[styles.stepBtn, { borderColor: palette.border, backgroundColor: palette.surface }]}
                  onPress={() => setDurationSec((v) => v + 5)}
                >
                  <Text style={[styles.stepBtnText, { color: palette.textPrimary }]}>+5s</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>
                Intensity (optional)
              </Text>
              <View style={styles.chipRow}>
                {INTENSITIES.map((item) => {
                  const selected = intensity === item.value;
                  return (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected ? palette.activeSurface : palette.elevated,
                          borderColor: selected ? palette.activeAccent : palette.border,
                        },
                      ]}
                      onPress={() => setIntensity(selected ? undefined : item.value)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: selected ? palette.activeAccent : palette.textPrimary },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Note (optional)</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.elevated,
                    borderColor: palette.border,
                    color: palette.textPrimary,
                  },
                ]}
                value={note}
                onChangeText={setNote}
                placeholder="e.g., Lower back pressure, peaked slowly"
                placeholderTextColor={palette.textSecondary}
                multiline
                maxLength={200}
              />
            </View>
          </ScrollView>

          <View style={styles.actionRow}>
            <Pressable
              style={[
                styles.deleteBtn,
                { backgroundColor: palette.dangerSurface, borderColor: palette.danger },
              ]}
              onPress={handleDelete}
              accessibilityRole="button"
              accessibilityLabel="Delete contraction"
            >
              <Ionicons name="trash-outline" size={20} color={palette.danger} />
            </Pressable>
            <Pressable
              style={[styles.saveBtn, { backgroundColor: palette.restAccent }]}
              onPress={handleSave}
              accessibilityRole="button"
            >
              <Text style={[styles.saveBtnText, { color: palette.onAccent }]}>Save Changes</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: 20,
    maxHeight: '88%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  content: {
    gap: 14,
    paddingBottom: 12,
  },
  controlBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepBtn: {
    minWidth: 68,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  valueText: {
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 10,
  },
  chip: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 15,
    fontWeight: '600',
  },
  input: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    minHeight: 74,
    textAlignVertical: 'top',
    fontSize: 15,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  deleteBtn: {
    width: 54,
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    flex: 1,
    minHeight: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
});
