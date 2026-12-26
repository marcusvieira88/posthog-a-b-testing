import { z } from 'zod';
import { FieldDefinition, SignupVariant, fieldsOf } from './signup-variants.js';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function todayUtc(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function isRealDate(value: string): boolean {
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function schemaForField(field: FieldDefinition, now: Date): z.ZodType {
  let schema: z.ZodType;

  switch (field.type) {
    case 'text':
      schema = z
        .string()
        .trim()
        .min(field.required ? 1 : 0)
        .max(120);
      break;
    case 'email':
      schema = z.email();
      break;
    case 'phone':
      schema = z
        .string()
        .trim()
        .regex(/^\+?[0-9 ()-]{6,20}$/, 'Invalid phone number');
      break;
    case 'number':
      schema = z
        .number()
        .int()
        .min(field.min ?? Number.MIN_SAFE_INTEGER)
        .max(field.max ?? Number.MAX_SAFE_INTEGER);
      break;
    case 'select': {
      const values = (field.options ?? []).map((o) => o.value);
      schema = z.string().refine((v) => values.includes(v), {
        message: `Must be one of: ${values.join(', ')}`,
      });
      break;
    }
    case 'checkbox':
      schema = field.required
        ? z.literal(true, { error: 'Must be accepted' })
        : z.boolean();
      break;
    case 'date': {
      const today = todayUtc(now);
      schema = z
        .string()
        .regex(ISO_DATE, 'Use the format YYYY-MM-DD')
        .refine(isRealDate, 'Not a valid date')
        .refine(
          (v) =>
            field.dateRule === 'future'
              ? v >= today
              : field.dateRule === 'past'
                ? v < today
                : true,
          field.dateRule === 'future'
            ? 'Date must be today or later'
            : 'Date must be in the past',
        );
      break;
    }
  }

  return field.required ? schema : schema.optional();
}

/**
 * Builds a strict Zod schema for the answers of one signup variant: every
 * required field of that variant must be present and unknown fields are
 * rejected, so a `minimal` payload can't be submitted as `extended`.
 */
export function answersSchemaFor(
  variant: SignupVariant,
  now: Date = new Date(),
) {
  const shape: Record<string, z.ZodType> = {};
  for (const field of fieldsOf(variant)) {
    shape[field.key] = schemaForField(field, now);
  }
  return z.strictObject(shape);
}
