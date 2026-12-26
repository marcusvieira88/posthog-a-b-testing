import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { colors, radius, spacing } from '../lib/theme';

export default function SuccessScreen() {
  const { code, visitDate, timeSlot } = useLocalSearchParams<{
    code: string;
    visitDate?: string;
    timeSlot?: string;
  }>();

  return (
    <View style={styles.container}>
      <Text style={styles.icon}>✓</Text>
      <Text style={styles.title}>You&apos;re registered!</Text>
      <Text style={styles.body}>
        See you at the Reichstag{visitDate ? ` on ${visitDate}` : ''}
        {timeSlot ? ` at ${timeSlot}` : ''}. Bring an ID document for the security check.
      </Text>

      <View style={styles.codeBox}>
        <Text style={styles.codeLabel}>Confirmation code</Text>
        <Text style={styles.code} selectable>
          {code}
        </Text>
      </View>

      <View style={styles.row}>
        <Button title="Done" onPress={() => router.dismissTo('/')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  icon: {
    fontSize: 44,
    color: colors.primaryText,
    backgroundColor: colors.success,
    width: 84,
    height: 84,
    lineHeight: 84,
    borderRadius: 42,
    textAlign: 'center',
    overflow: 'hidden',
  },
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  body: { fontSize: 16, color: colors.muted, textAlign: 'center', lineHeight: 23 },
  codeBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    marginVertical: spacing.md,
  },
  codeLabel: { color: colors.muted, fontSize: 13 },
  code: { fontSize: 28, fontWeight: '800', letterSpacing: 4, color: colors.primary },
  row: { flexDirection: 'row', alignSelf: 'stretch' },
});
