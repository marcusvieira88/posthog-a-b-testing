/**
 * The three variants of the Reichstag visit signup flow.
 *
 * The PostHog multivariate feature flag `SIGNUP_FLAG_KEY` decides which
 * variant a visitor gets. Every variant has the same 4 steps (same step ids,
 * so funnels can be compared step by step), but asks for fewer or more fields.
 *
 * This file is the single source of truth: the API sends the selected
 * variant's steps to the app, and validates the submitted answers against it.
 */

export const SIGNUP_FLAG_KEY = 'reichstag-signup-flow';

export const SIGNUP_VARIANTS = ['control', 'minimal', 'extended'] as const;
export type SignupVariant = (typeof SIGNUP_VARIANTS)[number];

/** Variant used when PostHog is not configured or the flag can't be evaluated. */
export const FALLBACK_VARIANT: SignupVariant = 'control';

export type FieldType =
  'text' | 'email' | 'phone' | 'date' | 'select' | 'number' | 'checkbox';

export interface FieldOption {
  value: string;
  label: string;
}

export interface FieldDefinition {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options?: FieldOption[];
  /** For `number` fields. */
  min?: number;
  max?: number;
  /** For `date` fields: whether the date must be in the future or the past. */
  dateRule?: 'future' | 'past';
}

export type StepId = 'visitor' | 'visit' | 'security' | 'confirm';

export interface StepDefinition {
  id: StepId;
  title: string;
  subtitle: string;
  fields: FieldDefinition[];
}

// ---------------------------------------------------------------------------
// Reusable field definitions
// ---------------------------------------------------------------------------

const TIME_SLOTS: FieldOption[] = [
  '08:00',
  '10:00',
  '12:00',
  '14:00',
  '16:00',
  '18:00',
  '20:00',
].map((t) => ({ value: t, label: t }));

const NATIONALITIES: FieldOption[] = [
  { value: 'DE', label: 'German' },
  { value: 'EU', label: 'Other EU country' },
  { value: 'UK', label: 'United Kingdom' },
  { value: 'US', label: 'United States' },
  { value: 'OTHER', label: 'Other' },
];

const f = {
  firstName: {
    key: 'firstName',
    label: 'First name',
    type: 'text',
    required: true,
    placeholder: 'Max',
  },
  lastName: {
    key: 'lastName',
    label: 'Last name',
    type: 'text',
    required: true,
    placeholder: 'Mustermann',
  },
  fullName: {
    key: 'fullName',
    label: 'Full name',
    type: 'text',
    required: true,
    placeholder: 'Max Mustermann',
  },
  email: {
    key: 'email',
    label: 'Email',
    type: 'email',
    required: true,
    placeholder: 'max@example.com',
    helpText: 'We send your confirmation here.',
  },
  phone: {
    key: 'phone',
    label: 'Phone number',
    type: 'phone',
    required: true,
    placeholder: '+49 30 1234567',
  },
  visitDate: {
    key: 'visitDate',
    label: 'Visit date',
    type: 'date',
    required: true,
    placeholder: 'YYYY-MM-DD',
    dateRule: 'future',
  },
  timeSlot: {
    key: 'timeSlot',
    label: 'Time slot',
    type: 'select',
    required: true,
    options: TIME_SLOTS,
  },
  groupSize: {
    key: 'groupSize',
    label: 'Number of visitors',
    type: 'number',
    required: true,
    min: 1,
    max: 8,
    placeholder: '1',
  },
  tourLanguage: {
    key: 'tourLanguage',
    label: 'Audio guide language',
    type: 'select',
    required: true,
    options: [
      { value: 'de', label: 'Deutsch' },
      { value: 'en', label: 'English' },
      { value: 'fr', label: 'Français' },
      { value: 'es', label: 'Español' },
    ],
  },
  dateOfBirth: {
    key: 'dateOfBirth',
    label: 'Date of birth',
    type: 'date',
    required: true,
    placeholder: 'YYYY-MM-DD',
    dateRule: 'past',
    helpText: 'Required for the security check at the entrance.',
  },
  nationality: {
    key: 'nationality',
    label: 'Nationality',
    type: 'select',
    required: true,
    options: NATIONALITIES,
  },
  idDocumentType: {
    key: 'idDocumentType',
    label: 'ID document',
    type: 'select',
    required: true,
    options: [
      { value: 'id_card', label: 'ID card' },
      { value: 'passport', label: 'Passport' },
    ],
  },
  idDocumentNumber: {
    key: 'idDocumentNumber',
    label: 'Document number',
    type: 'text',
    required: true,
    placeholder: 'L01X00T47',
  },
  referralSource: {
    key: 'referralSource',
    label: 'How did you hear about us?',
    type: 'select',
    required: false,
    options: [
      { value: 'search', label: 'Search engine' },
      { value: 'friends', label: 'Friends & family' },
      { value: 'social', label: 'Social media' },
      { value: 'travel_guide', label: 'Travel guide' },
    ],
  },
  newsletterOptIn: {
    key: 'newsletterOptIn',
    label: 'Send me news about events at the Bundestag',
    type: 'checkbox',
    required: false,
  },
  privacyConsent: {
    key: 'privacyConsent',
    label: 'I agree that my data is used to process my visit registration',
    type: 'checkbox',
    required: true,
  },
} satisfies Record<string, FieldDefinition>;

// ---------------------------------------------------------------------------
// Steps per variant
// ---------------------------------------------------------------------------

const step = (
  id: StepId,
  title: string,
  subtitle: string,
  fields: FieldDefinition[],
): StepDefinition => ({ id, title, subtitle, fields });

export const VARIANT_STEPS: Record<SignupVariant, StepDefinition[]> = {
  /** Baseline: a balanced form. */
  control: [
    step('visitor', 'About you', 'Who is visiting?', [
      f.firstName,
      f.lastName,
      f.email,
    ]),
    step('visit', 'Your visit', 'Pick a day and time', [
      f.visitDate,
      f.timeSlot,
    ]),
    step('security', 'Security check', 'Required by the Bundestag', [
      f.dateOfBirth,
      f.nationality,
    ]),
    step('confirm', 'Confirm', 'Review and send your registration', [
      f.privacyConsent,
    ]),
  ],

  /** Fewest fields: tests whether less friction gives more signups. */
  minimal: [
    step('visitor', 'About you', 'Who is visiting?', [f.fullName, f.email]),
    step('visit', 'Your visit', 'Pick a day', [f.visitDate]),
    step('security', 'Security check', 'Required by the Bundestag', [
      f.dateOfBirth,
    ]),
    step('confirm', 'Confirm', 'Review and send your registration', [
      f.privacyConsent,
    ]),
  ],

  /** Most fields: tests whether richer data costs us signups. */
  extended: [
    step('visitor', 'About you', 'Who is visiting?', [
      f.firstName,
      f.lastName,
      f.email,
      f.phone,
    ]),
    step('visit', 'Your visit', 'Plan your visit', [
      f.visitDate,
      f.timeSlot,
      f.groupSize,
      f.tourLanguage,
    ]),
    step('security', 'Security check', 'Required by the Bundestag', [
      f.dateOfBirth,
      f.nationality,
      f.idDocumentType,
      f.idDocumentNumber,
    ]),
    step('confirm', 'Confirm', 'Review and send your registration', [
      f.referralSource,
      f.newsletterOptIn,
      f.privacyConsent,
    ]),
  ],
};

export function isSignupVariant(value: unknown): value is SignupVariant {
  return (
    typeof value === 'string' &&
    (SIGNUP_VARIANTS as readonly string[]).includes(value)
  );
}

export function fieldsOf(variant: SignupVariant): FieldDefinition[] {
  return VARIANT_STEPS[variant].flatMap((s) => s.fields);
}
