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
  const { palette, styleSpec, updateContraction, deleteContraction } = useContractions();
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
      `Remove the entry from ${formatClockTime(contraction.startedAt)}?`,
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
        <View style={[styles.sheet, { backgroundColor: palette.surface }]}>
          <View style={styles.headerRow}>
            <Text
              style={[
                styles.title,
                { color: palette.textPrimary, fontFamily: styleSpec.displayFont },
              ]}
            >
              Edit entry
            </Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close editor">
              <Ionicons name="close" size={22} color={palette.textSecondary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <View style={[styles.controlRow, { borderBottomColor: palette.hairline }]}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Start time</Text>
              <View style={styles.stepper}>
                <Pressable
                  style={[styles.stepBtn, { backgroundColor: palette.elevated }]}
                  onPress={() => setStartOffsetMin((v) => v - 1)}
                >
                  <Text style={[styles.stepBtnText, { color: palette.textPrimary }]}>-1m</Text>
                </Pressable>
                <Text style={[styles.valueText, { color: palette.textPrimary }]}>
                  {formatClockTime(adjustedStart)}
                </Text>
                <Pressable
                  style={[styles.stepBtn, { backgroundColor: palette.elevated }]}
                  onPress={() => setStartOffsetMin((v) => v + 1)}
                >
                  <Text style={[styles.stepBtnText, { color: palette.textPrimary }]}>+1m</Text>
                </Pressable>
              </View>
            </View>

            <View style={[styles.controlRow, { borderBottomColor: palette.hairline }]}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Duration</Text>
              <View style={styles.stepper}>
                <Pressable
                  style={[styles.stepBtn, { backgroundColor: palette.elevated }]}
                  onPress={() => setDurationSec((v) => Math.max(1, v - 5))}
                >
                  <Text style={[styles.stepBtnText, { color: palette.textPrimary }]}>-5s</Text>
                </Pressable>
                <Text style={[styles.valueText, { color: palette.textPrimary }]}>
                  {formatDurationShort(durationSec)}
                </Text>
                <Pressable
                  style={[styles.stepBtn, { backgroundColor: palette.elevated }]}
                  onPress={() => setDurationSec((v) => v + 5)}
                >
                  <Text style={[styles.stepBtnText, { color: palette.textPrimary }]}>+5s</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Intensity</Text>
              <View style={styles.chipRow}>
                {INTENSITIES.map((item) => {
                  const selected = intensity === item.value;
                  return (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected ? palette.activeSurface : 'transparent',
                          borderColor: selected ? palette.activeAccent : palette.hairline,
                        },
                      ]}
                      onPress={() => setIntensity(selected ? undefined : item.value)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: selected ? palette.activeAccent : palette.textSecondary },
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
              <Text style={[styles.label, { color: palette.textSecondary }]}>Note</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.elevated,
                    color: palette.textPrimary,
                  },
                ]}
                value={note}
                onChangeText={setNote}
                placeholder="Optional note (e.g., lower back pressure)"
                placeholderTextColor={palette.textMuted}
                multiline
                maxLength={200}
              />
            </View>
          </ScrollView>

          <View style={styles.actionRow}>
            <Pressable
              style={[styles.deleteBtn, { backgroundColor: palette.dangerSurface }]}
              onPress={handleDelete}
              accessibilityRole="button"
              accessibilityLabel="Delete contraction"
            >
              <Ionicons name="trash-outline" size={17} color={palette.danger} />
              <Text style={[styles.deleteBtnText, { color: palette.danger }]}>Delete</Text>
            </Pressable>
            <Pressable
              style={[styles.saveBtn, { backgroundColor: palette.restAccent }]}
              onPress={handleSave}
              accessibilityRole="button"
            >
              <Text style={[styles.saveBtnText, { color: palette.onAccent }]}>Save</Text>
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
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 22,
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
    fontWeight: '600',
  },
  content: {
    gap: 16,
    paddingBottom: 14,
  },
  controlRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 14,
    gap: 10,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepBtn: {
    minWidth: 64,
    minHeight: 42,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  valueText: {
    fontSize: 19,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flex: 1,
    minHeight: 44,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    borderRadius: 14,
    padding: 14,
    minHeight: 74,
    textAlignVertical: 'top',
    fontSize: 15,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  deleteBtn: {
    minWidth: 104,
    minHeight: 52,
    borderRadius: 999,
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  saveBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
