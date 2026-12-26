import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { PosthogService } from '../posthog/posthog.service.js';
import { answersSchemaFor } from './answers-schema.js';
import { CreateRegistrationDto } from './signup.schemas.js';
import {
  FALLBACK_VARIANT,
  SIGNUP_FLAG_KEY,
  SignupVariant,
  StepDefinition,
  VARIANT_STEPS,
  fieldsOf,
  isSignupVariant,
} from './signup-variants.js';

export interface SignupFlow {
  flagKey: string;
  variant: SignupVariant;
  /** `posthog` when the flag was evaluated, `fallback` when the default was used. */
  source: 'posthog' | 'fallback';
  steps: StepDefinition[];
}

export interface Registration {
  id: string;
  confirmationCode: string;
  distinctId: string;
  variant: SignupVariant;
  answers: Record<string, unknown>;
  createdAt: string;
}

@Injectable()
export class SignupService {
  private readonly logger = new Logger(SignupService.name);
  /** In-memory store: this is a demo backend for the A/B test, not a booking system. */
  private readonly registrations = new Map<string, Registration>();

  constructor(private readonly posthog: PosthogService) {}

  /** Asks PostHog which signup variant this visitor is bucketed into. */
  async resolveVariant(
    distinctId: string,
  ): Promise<{ variant: SignupVariant; source: SignupFlow['source'] }> {
    const value = await this.posthog.getFeatureFlag(
      SIGNUP_FLAG_KEY,
      distinctId,
    );
    if (isSignupVariant(value)) return { variant: value, source: 'posthog' };

    if (value !== undefined) {
      this.logger.warn(
        `Flag "${SIGNUP_FLAG_KEY}" returned unexpected value ${JSON.stringify(value)} for ${distinctId}; using "${FALLBACK_VARIANT}".`,
      );
    }
    return { variant: FALLBACK_VARIANT, source: 'fallback' };
  }

  async getFlow(distinctId: string): Promise<SignupFlow> {
    const { variant, source } = await this.resolveVariant(distinctId);
    return {
      flagKey: SIGNUP_FLAG_KEY,
      variant,
      source,
      steps: VARIANT_STEPS[variant],
    };
  }

  async register(dto: CreateRegistrationDto): Promise<Registration> {
    const { variant: serverVariant, source } = await this.resolveVariant(
      dto.distinctId,
    );

    // The server is the authority on the variant. If PostHog couldn't be
    // reached we trust the variant the app rendered, otherwise both must agree.
    const variant = source === 'posthog' ? serverVariant : dto.variant;
    if (source === 'posthog' && dto.variant !== serverVariant) {
      this.posthog.capture(
        dto.distinctId,
        'reichstag_signup_variant_mismatch',
        {
          client_variant: dto.variant,
          server_variant: serverVariant,
        },
      );
      throw new ConflictException({
        message: `Signup variant changed from "${dto.variant}" to "${serverVariant}". Reload the signup flow.`,
        variant: serverVariant,
      });
    }

    const parsed = answersSchemaFor(variant).safeParse(dto.answers);
    if (!parsed.success) {
      const errors = parsed.error.issues.map((i) => ({
        field: i.path.join('.') || '(root)',
        message: i.message,
      }));
      this.posthog.capture(dto.distinctId, 'reichstag_signup_rejected', {
        signup_variant: variant,
        [`$feature/${SIGNUP_FLAG_KEY}`]: variant,
        error_fields: errors.map((e) => e.field),
      });
      throw new BadRequestException({ message: 'Invalid answers', errors });
    }

    const registration: Registration = {
      id: randomUUID(),
      confirmationCode: randomBytes(4).toString('hex').toUpperCase(),
      distinctId: dto.distinctId,
      variant,
      answers: parsed.data,
      createdAt: new Date().toISOString(),
    };
    this.registrations.set(registration.id, registration);

    // Server-side conversion event: this is the most reliable goal metric for
    // the experiment, because it only fires for registrations that were saved.
    // `$feature/<flag>` ties the event to the variant in PostHog experiments.
    this.posthog.capture(dto.distinctId, 'reichstag_signup_registered', {
      signup_variant: variant,
      [`$feature/${SIGNUP_FLAG_KEY}`]: variant,
      flag_source: source,
      field_count: fieldsOf(variant).length,
      duration_ms: dto.durationMs,
      visit_date: parsed.data.visitDate,
      registration_id: registration.id,
    });

    return registration;
  }

  findOne(id: string): Registration | undefined {
    return this.registrations.get(id);
  }
}
