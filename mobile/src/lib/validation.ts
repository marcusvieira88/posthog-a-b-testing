import type { AnswerValue, FieldDefinition } from './types';

/**
 * Client-side checks, matching the API rules in
 * backend/src/signup/answers-schema.ts. The API validates again on submit.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ()-]{6,20}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const today = () => new Date().toISOString().slice(0, 10);

function isRealDate(value: string) {
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function isEmpty(value: AnswerValue | undefined) {
  return value === undefined || value === '' || value === false;
}

/** Returns an error message, or null when the value is valid. */
export function validateField(field: FieldDefinition, value: AnswerValue | undefined): string | null {
  if (isEmpty(value)) {
    if (!field.required) return null;
    return field.type === 'checkbox' ? 'Please accept to continue' : 'This field is required';
  }

  switch (field.type) {
    case 'text':
      return String(value).trim().length > 120 ? 'Too long' : null;
    case 'email':
      return EMAIL.test(String(value).trim()) ? null : 'Enter a valid email';
    case 'phone':
      return PHONE.test(String(value).trim()) ? null : 'Enter a valid phone number';
    case 'number': {
      const n = Number(value);
      if (!Number.isInteger(n)) return 'Enter a whole number';
      if (field.min !== undefined && n < field.min) return `Minimum is ${field.min}`;
      if (field.max !== undefined && n > field.max) return `Maximum is ${field.max}`;
      return null;
    }
    case 'select':
      return field.options?.some((o) => o.value === value) ? null : 'Choose an option';
    case 'date': {
      const v = String(value);
      if (!ISO_DATE.test(v) || !isRealDate(v)) return 'Use the format YYYY-MM-DD';
      if (field.dateRule === 'future' && v < today()) return 'Choose today or a later date';
      if (field.dateRule === 'past' && v >= today()) return 'Must be a date in the past';
      return null;
    }
    case 'checkbox':
      return null;
  }
}

export function validateFields(
  fields: FieldDefinition[],
  answers: Record<string, AnswerValue>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const error = validateField(field, answers[field.key]);
    if (error) errors[field.key] = error;
  }
  return errors;
}

/** Turns typed digits into YYYY-MM-DD while the user types. */
export function formatDateInput(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}
