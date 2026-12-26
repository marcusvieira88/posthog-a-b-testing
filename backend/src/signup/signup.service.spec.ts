import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PosthogService } from '../posthog/posthog.service.js';
import { SignupService } from './signup.service.js';
import { SIGNUP_FLAG_KEY, VARIANT_STEPS } from './signup-variants.js';

const FUTURE = '2099-06-01';

const validAnswers = {
  control: {
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    visitDate: FUTURE,
    timeSlot: '10:00',
    dateOfBirth: '1990-12-10',
    nationality: 'UK',
    privacyConsent: true,
  },
  minimal: {
    fullName: 'Ada Lovelace',
    email: 'ada@example.com',
    visitDate: FUTURE,
    dateOfBirth: '1990-12-10',
    privacyConsent: true,
  },
  extended: {
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '+49 30 1234567',
    visitDate: FUTURE,
    timeSlot: '14:00',
    groupSize: 2,
    tourLanguage: 'en',
    dateOfBirth: '1990-12-10',
    nationality: 'UK',
    idDocumentType: 'passport',
    idDocumentNumber: 'X1234567',
    privacyConsent: true,
  },
};

function setup(flagValue: string | boolean | undefined) {
  const posthog = {
    getFeatureFlag: vi.fn().mockResolvedValue(flagValue),
    capture: vi.fn(),
    enabled: flagValue !== undefined,
  };
  const service = new SignupService(posthog as unknown as PosthogService);
  return { service, posthog };
}

describe('SignupService', () => {
  describe('getFlow', () => {
    it.each(['control', 'minimal', 'extended'] as const)(
      'returns the steps of the "%s" variant chosen by PostHog',
      async (variant) => {
        const { service, posthog } = setup(variant);
        const flow = await service.getFlow('user-1');

        expect(posthog.getFeatureFlag).toHaveBeenCalledWith(
          SIGNUP_FLAG_KEY,
          'user-1',
        );
        expect(flow).toMatchObject({ variant, source: 'posthog' });
        expect(flow.steps).toBe(VARIANT_STEPS[variant]);
      },
    );

    it('falls back to control when the flag is missing or unknown', async () => {
      expect(await setup(undefined).service.getFlow('u')).toMatchObject({
        variant: 'control',
        source: 'fallback',
      });
      expect(await setup('weird-variant').service.getFlow('u')).toMatchObject({
        variant: 'control',
        source: 'fallback',
      });
    });
  });

  it('every variant has the same 4 steps in the same order', () => {
    const ids = (v: keyof typeof VARIANT_STEPS) =>
      VARIANT_STEPS[v].map((s) => s.id);
    expect(ids('control')).toEqual(['visitor', 'visit', 'security', 'confirm']);
    expect(ids('minimal')).toEqual(ids('control'));
    expect(ids('extended')).toEqual(ids('control'));
  });

  describe('register', () => {
    it.each(['control', 'minimal', 'extended'] as const)(
      'accepts valid "%s" answers and captures the conversion event',
      async (variant) => {
        const { service, posthog } = setup(variant);
        const reg = await service.register({
          distinctId: 'user-1',
          variant,
          answers: validAnswers[variant],
        });

        expect(reg.variant).toBe(variant);
        expect(reg.confirmationCode).toMatch(/^[0-9A-F]{8}$/);
        expect(service.findOne(reg.id)).toEqual(reg);
        expect(posthog.capture).toHaveBeenCalledWith(
          'user-1',
          'reichstag_signup_registered',
          expect.objectContaining({
            signup_variant: variant,
            [`$feature/${SIGNUP_FLAG_KEY}`]: variant,
          }),
        );
      },
    );

    it('rejects answers that belong to another variant', async () => {
      const { service, posthog } = setup('extended');
      await expect(
        service.register({
          distinctId: 'user-1',
          variant: 'extended',
          answers: validAnswers.minimal,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(posthog.capture).toHaveBeenCalledWith(
        'user-1',
        'reichstag_signup_rejected',
        expect.anything(),
      );
    });

    it('rejects a past visit date, a future birth date and missing consent', async () => {
      const { service } = setup('minimal');
      const err = await service
        .register({
          distinctId: 'user-1',
          variant: 'minimal',
          answers: {
            ...validAnswers.minimal,
            visitDate: '2000-01-01',
            dateOfBirth: FUTURE,
            privacyConsent: false,
          },
        })
        .catch((e: BadRequestException) => e);

      expect(err).toBeInstanceOf(BadRequestException);
      const fields = (
        (err as BadRequestException).getResponse() as {
          errors: { field: string }[];
        }
      ).errors.map((e) => e.field);
      expect(fields.sort()).toEqual(
        ['dateOfBirth', 'privacyConsent', 'visitDate'].sort(),
      );
    });

    it('returns 409 when the app rendered a different variant than PostHog assigns', async () => {
      const { service } = setup('extended');
      await expect(
        service.register({
          distinctId: 'user-1',
          variant: 'minimal',
          answers: validAnswers.minimal,
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('trusts the app variant when PostHog is unavailable', async () => {
      const { service } = setup(undefined);
      const reg = await service.register({
        distinctId: 'user-1',
        variant: 'minimal',
        answers: validAnswers.minimal,
      });
      expect(reg.variant).toBe('minimal');
    });
  });
});
