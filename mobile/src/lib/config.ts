import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** PostHog project token (phc_...) of EU project 419162. */
export const POSTHOG_PROJECT_TOKEN = process.env.EXPO_PUBLIC_POSTHOG_API_KEY ?? '';
export const POSTHOG_HOST =
  process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://eu.i.posthog.com';

/** Must match SIGNUP_FLAG_KEY in the backend (backend/src/signup/signup-variants.ts). */
export const SIGNUP_FLAG_KEY = 'reichstag-signup-flow';

/**
 * Base URL of the NestJS API.
 * EXPO_PUBLIC_API_URL wins. Otherwise, in development, use the machine that
 * runs the Expo dev server (works on simulators and on physical devices in the
 * same Wi-Fi), with the Android emulator's alias as a last resort.
 */
function resolveApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;

  const devHost = Constants.expoConfig?.hostUri?.split(':')[0];
  if (devHost) return `http://${devHost}:3000`;

  return Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
}

export const API_URL = resolveApiUrl();
