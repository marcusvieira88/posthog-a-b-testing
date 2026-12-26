import { router } from 'expo-router';
import { usePostHog } from 'posthog-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { API_URL } from '../lib/config';
import { colors, radius, spacing } from '../lib/theme';

export default function WelcomeScreen() {
  const posthog = usePostHog();
  const [distinctId, setDistinctId] = useState(() => posthog?.getDistinctId() ?? '');

  /** Dev helper: a new anonymous id gets bucketed again, so you can see the other variants. */
  async function resetIdentity() {
    posthog?.reset();
    await posthog?.reloadFeatureFlagsAsync();
    setDistinctId(posthog?.getDistinctId() ?? '');
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.hero}>
        <Text style={styles.kicker}>Berlin · Free entry</Text>
        <Text style={styles.title}>Visit the Reichstag dome</Text>
        <Text style={styles.body}>
          Walk up the glass dome of the Reichstag building and enjoy the view over Berlin. Entry is
          free, but you need to register in advance for the security check.
        </Text>
      </View>

      <View style={styles.row}>
        <Button title="Register for a free visit" onPress={() => router.push('/signup')} />
      </View>

      <Text style={styles.disclaimer}>
        Demo app for A/B testing a signup flow. Not affiliated with the German Bundestag.
      </Text>

      {__DEV__ && (
        <View style={styles.devBox}>
          <Text style={styles.devTitle}>Developer</Text>
          <Text style={styles.devText} selectable>
            PostHog distinct id: {distinctId || '(PostHog disabled)'}
          </Text>
          <Text style={styles.devText} selectable>
            API: {API_URL}
          </Text>
          <View style={[styles.row, { marginTop: spacing.sm }]}>
            <Button title="Reset identity (new variant)" variant="secondary" onPress={resetIdentity} />
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg },
  hero: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  kicker: { color: colors.accent, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  title: { color: colors.primaryText, fontSize: 30, fontWeight: '800' },
  body: { color: '#DCE3EC', fontSize: 16, lineHeight: 23 },
  row: { flexDirection: 'row' },
  disclaimer: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  devBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  devTitle: { fontWeight: '700', color: colors.muted },
  devText: { color: colors.muted, fontSize: 12 },
});
