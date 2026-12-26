import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing } from '../lib/theme';
import type { AnswerValue, FieldDefinition } from '../lib/types';
import { formatDateInput } from '../lib/validation';

interface Props {
  field: FieldDefinition;
  value: AnswerValue | undefined;
  error?: string;
  onChange: (value: AnswerValue) => void;
}

/** Renders one field from the API's step definition. */
export function FormField({ field, value, error, onChange }: Props) {
  if (field.type === 'checkbox') {
    const checked = value === true;
    return (
      <View style={styles.field}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
          onPress={() => onChange(!checked)}
          style={styles.checkboxRow}>
          <View style={[styles.checkbox, checked && styles.checkboxChecked, error && styles.inputError]}>
            {checked && <Text style={styles.checkmark}>✓</Text>}
          </View>
          <Text style={styles.checkboxLabel}>
            {field.label}
            {field.required && <Text style={styles.required}> *</Text>}
          </Text>
        </Pressable>
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
    );
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {field.label}
        {field.required ? <Text style={styles.required}> *</Text> : <Text style={styles.optional}> (optional)</Text>}
      </Text>
      {renderInput(field, value, onChange, Boolean(error))}
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : (
        field.helpText && <Text style={styles.help}>{field.helpText}</Text>
      )}
    </View>
  );
}

function renderInput(
  field: FieldDefinition,
  value: AnswerValue | undefined,
  onChange: (value: AnswerValue) => void,
  hasError: boolean,
) {
  switch (field.type) {
    case 'select':
      return (
        <View style={styles.chips}>
          {field.options?.map((option) => {
            const selected = value === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => onChange(option.value)}
                style={[styles.chip, selected && styles.chipSelected, hasError && styles.inputError]}>
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      );

    case 'number': {
      const n = typeof value === 'number' ? value : (field.min ?? 0);
      const min = field.min ?? Number.MIN_SAFE_INTEGER;
      const max = field.max ?? Number.MAX_SAFE_INTEGER;
      return (
        <View style={styles.stepper}>
          <Pressable
            accessibilityLabel={`Decrease ${field.label}`}
            disabled={n <= min}
            onPress={() => onChange(Math.max(min, n - 1))}
            style={[styles.stepperButton, n <= min && styles.disabled]}>
            <Text style={styles.stepperButtonText}>−</Text>
          </Pressable>
          <Text style={styles.stepperValue}>{typeof value === 'number' ? value : '–'}</Text>
          <Pressable
            accessibilityLabel={`Increase ${field.label}`}
            disabled={n >= max}
            onPress={() => onChange(typeof value === 'number' ? Math.min(max, n + 1) : n)}
            style={[styles.stepperButton, n >= max && styles.disabled]}>
            <Text style={styles.stepperButtonText}>+</Text>
          </Pressable>
        </View>
      );
    }

    default: {
      const keyboard = {
        email: 'email-address',
        phone: 'phone-pad',
        date: 'number-pad',
        text: 'default',
      } as const;
      return (
        <TextInput
          value={typeof value === 'string' ? value : ''}
          onChangeText={(text) => onChange(field.type === 'date' ? formatDateInput(text) : text)}
          placeholder={field.placeholder}
          placeholderTextColor={colors.muted}
          keyboardType={keyboard[field.type as keyof typeof keyboard] ?? 'default'}
          autoCapitalize={field.type === 'text' ? 'words' : 'none'}
          autoCorrect={false}
          autoComplete={
            field.type === 'email' ? 'email' : field.type === 'phone' ? 'tel' : undefined
          }
          maxLength={field.type === 'date' ? 10 : 120}
          style={[styles.input, hasError && styles.inputError]}
        />
      );
    }
  }
}

const styles = StyleSheet.create({
  field: { marginBottom: spacing.lg },
  label: { fontSize: 15, fontWeight: '600', color: colors.text, marginBottom: spacing.sm },
  required: { color: colors.error },
  optional: { color: colors.muted, fontWeight: '400' },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.text,
  },
  inputError: { borderColor: colors.error },
  error: { color: colors.error, fontSize: 13, marginTop: spacing.xs },
  help: { color: colors.muted, fontSize: 13, marginTop: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: 15 },
  chipTextSelected: { color: colors.primaryText, fontWeight: '600' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stepperButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonText: { color: colors.primaryText, fontSize: 22, fontWeight: '600' },
  stepperValue: { fontSize: 20, fontWeight: '600', minWidth: 32, textAlign: 'center', color: colors.text },
  disabled: { opacity: 0.35 },
  checkboxRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  checkboxChecked: { backgroundColor: colors.primary },
  checkmark: { color: colors.primaryText, fontSize: 16, fontWeight: '700' },
  checkboxLabel: { flex: 1, fontSize: 15, color: colors.text, lineHeight: 21 },
});
