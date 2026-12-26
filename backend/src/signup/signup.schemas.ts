import { z } from 'zod';
import { SIGNUP_VARIANTS } from './signup-variants.js';

/** PostHog distinct id sent by the app (anonymous id from posthog-react-native). */
const distinctId = z.string().trim().min(1).max(200);

export const getFlowQuerySchema = z.object({ distinctId });
export type GetFlowQuery = z.infer<typeof getFlowQuerySchema>;

/**
 * Envelope of a registration. `answers` is validated in SignupService against
 * the variant the server evaluates for this distinct id.
 */
export const createRegistrationSchema = z.object({
  distinctId,
  variant: z.enum(SIGNUP_VARIANTS),
  answers: z.record(z.string(), z.unknown()),
  /** Time the visitor spent in the flow, reported by the app. */
  durationMs: z.number().int().nonnegative().optional(),
});
export type CreateRegistrationDto = z.infer<typeof createRegistrationSchema>;
