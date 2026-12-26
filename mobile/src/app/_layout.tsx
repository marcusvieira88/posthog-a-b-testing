import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { PostHogProvider, usePostHog } from 'posthog-react-native';
import { useEffect } from 'react';
import { POSTHOG_HOST, POSTHOG_PROJECT_TOKEN } from '../lib/config';
import { colors } from '../lib/theme';

if (!POSTHOG_PROJECT_TOKEN) {
  console.warn(
    'EXPO_PUBLIC_POSTHOG_API_KEY is not set: PostHog is disabled. Copy .env.example to .env.local.',
  );
}

/** Expo Router screens aren't auto-captured by PostHog, so send $screen events here. */
function ScreenTracker() {
  const posthog = usePostHog();
  const pathname = usePathname();
  useEffect(() => {
    posthog?.screen(pathname);
  }, [posthog, pathname]);
  return null;
}

export default function RootLayout() {
  return (
    <PostHogProvider
      projectToken={POSTHOG_PROJECT_TOKEN || 'phc_missing'}
      autocapture={{ captureScreens: false, captureTouches: false }}
      options={{
        host: POSTHOG_HOST,
        disabled: !POSTHOG_PROJECT_TOKEN,
        // Flags are needed before the signup flow renders.
        preloadFeatureFlags: true,
        captureAppLifecycleEvents: true,
      }}>
      <ScreenTracker />
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}>
        <Stack.Screen name="index" options={{ title: 'Reichstag Visit' }} />
        <Stack.Screen name="signup" options={{ title: 'Register' }} />
        <Stack.Screen name="success" options={{ title: 'Confirmed', headerBackVisible: false, gestureEnabled: false }} />
      </Stack>
    </PostHogProvider>
  );
}
