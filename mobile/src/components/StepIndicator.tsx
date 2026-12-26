import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../lib/theme';

export function StepIndicator({ current, total }: { current: number; total: number }) {
  return (
    <View accessibilityLabel={`Step ${current + 1} of ${total}`}>
      <Text style={styles.label}>
        Step {current + 1} of {total}
      </Text>
      <View style={styles.track}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.segment, i <= current && styles.segmentActive]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, color: colors.muted, marginBottom: spacing.sm, fontWeight: '600' },
  track: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border },
  segmentActive: { backgroundColor: colors.accent },
});
