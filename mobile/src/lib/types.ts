/**
 * Mirrors the API contract in backend/src/signup/signup-variants.ts.
 * The app has no hard-coded form: it renders whatever steps the API returns
 * for the visitor's variant.
 */

export type SignupVariant = 'control' | 'minimal' | 'extended';

export type FieldType = 'text' | 'email' | 'phone' | 'date' | 'select' | 'number' | 'checkbox';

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
  min?: number;
  max?: number;
  dateRule?: 'future' | 'past';
}

export interface StepDefinition {
  id: 'visitor' | 'visit' | 'security' | 'confirm';
  title: string;
  subtitle: string;
  fields: FieldDefinition[];
}

export interface SignupFlow {
  flagKey: string;
  variant: SignupVariant;
  source: 'posthog' | 'fallback';
  steps: StepDefinition[];
}

export type AnswerValue = string | number | boolean;
export type Answers = Record<string, AnswerValue>;

export interface RegistrationResult {
  id: string;
  confirmationCode: string;
  variant: SignupVariant;
  createdAt: string;
}
