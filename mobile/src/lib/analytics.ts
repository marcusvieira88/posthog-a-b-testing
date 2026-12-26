import type PostHog from 'posthog-react-native';
import { SIGNUP_FLAG_KEY } from './config';
import type { SignupVariant } from './types';

/**
 * Funnel events of the signup flow. Use these in PostHog funnels/experiments:
 *   started → step_viewed (x4) → step_completed (x4) → submitted → registered (server)
 */
export const SignupEvents = {
  started: 'reichstag_signup_started',
  stepViewed: 'reichstag_signup_step_viewed',
  stepCompleted: 'reichstag_signup_step_completed',
  stepBack: 'reichstag_signup_step_back',
  validationError: 'reichstag_signup_validation_error',
  submitted: 'reichstag_signup_submitted',
  submitFailed: 'reichstag_signup_submit_failed',
  completed: 'reichstag_signup_completed',
  abandoned: 'reichstag_signup_abandoned',
} as const;

type SignupEvent = (typeof SignupEvents)[keyof typeof SignupEvents];
type Props = Record<string, string | number | boolean | string[] | null | undefined>;

/**
 * Captures a signup event tagged with the variant. `$feature/<flag>` is the
 * property PostHog experiments use to split results by variant.
 */
export function trackSignup(
  posthog: PostHog | undefined,
  event: SignupEvent,
  variant: SignupVariant,
  properties: Props = {},
) {
  posthog?.capture(event, {
    ...properties,
    signup_variant: variant,
    [`$feature/${SIGNUP_FLAG_KEY}`]: variant,
  });
}
