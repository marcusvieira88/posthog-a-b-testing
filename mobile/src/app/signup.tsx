import { router } from 'expo-router';
import { usePostHog, type PostHog } from 'posthog-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { FormField } from '../components/FormField';
import { StepIndicator } from '../components/StepIndicator';
import { SignupEvents, trackSignup } from '../lib/analytics';
import { ApiError, createRegistration, fetchSignupFlow } from '../lib/api';
import { SIGNUP_FLAG_KEY } from '../lib/config';
import { colors, radius, spacing } from '../lib/theme';
import type { AnswerValue, Answers, FieldDefinition, SignupFlow } from '../lib/types';
import { validateFields } from '../lib/validation';

interface PreparedFlow {
  flow: SignupFlow;
  clientFlag: string | boolean | undefined;
}

/**
 * Fetches the signup flow for this visitor. The API evaluates the PostHog flag
 * for the same distinct id the app uses, and returns that variant's steps.
 */
async function prepareFlow(posthog: PostHog | undefined): Promise<PreparedFlow> {
  const flow = await fetchSignupFlow(posthog?.getDistinctId() ?? 'anonymous');

  // The app also reads the flag itself: this records the client-side exposure
  // ($feature_flag_called) and lets us spot client/server drift.
  const clientFlag = posthog?.getFeatureFlag(SIGNUP_FLAG_KEY);

  // Every later event from this person carries the variant.
  await posthog?.register({ signup_variant: flow.variant });
  return { flow, clientFlag };
}

const elapsedSince = (start: number) => Date.now() - start;

export default function SignupScreen() {
  const posthog = usePostHog();

  const [flow, setFlow] = useState<SignupFlow | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const startedAt = useRef(0);
  const stepStartedAt = useRef(0);
  const completed = useRef(false);
  // Latest values for the unmount handler.
  const latest = useRef({ flow, stepIndex });
  useEffect(() => {
    latest.current = { flow, stepIndex };
  }, [flow, stepIndex]);

  // 1. Ask the API which variant this visitor gets (see prepareFlow).
  const applyFlow = useCallback(
    ({ flow: result, clientFlag }: PreparedFlow) => {
      setAnswers({});
      setErrors({});
      setStepIndex(0);
      startedAt.current = Date.now();
      setFlow(result);

      trackSignup(posthog, SignupEvents.started, result.variant, {
        flag_source: result.source,
        client_flag_value: clientFlag === undefined ? null : String(clientFlag),
        step_count: result.steps.length,
        field_count: result.steps.reduce((n, s) => n + s.fields.length, 0),
      });
    },
    [posthog],
  );

  const onLoadError = (err: unknown) =>
    setLoadError(err instanceof Error ? err.message : 'Something went wrong');

  useEffect(() => {
    let cancelled = false;
    prepareFlow(posthog).then(
      (prepared) => !cancelled && applyFlow(prepared),
      (err) => !cancelled && onLoadError(err),
    );
    return () => {
      cancelled = true;
    };
  }, [posthog, applyFlow]);

  const reloadFlow = useCallback(async () => {
    setLoadError(null);
    setFlow(null);
    await prepareFlow(posthog).then(applyFlow, onLoadError);
  }, [posthog, applyFlow]);

  // 2. One event per step view, the basis of the per-step funnel.
  useEffect(() => {
    if (!flow) return;
    const step = flow.steps[stepIndex];
    stepStartedAt.current = Date.now();
    trackSignup(posthog, SignupEvents.stepViewed, flow.variant, {
      step_id: step.id,
      step_index: stepIndex,
      step_field_count: step.fields.length,
    });
  }, [flow, stepIndex, posthog]);

  // 3. Leaving the screen before the registration is saved counts as abandoned.
  useEffect(
    () => () => {
      const { flow: f, stepIndex: i } = latest.current;
      if (f && !completed.current) {
        trackSignup(posthog, SignupEvents.abandoned, f.variant, {
          last_step_id: f.steps[i].id,
          last_step_index: i,
          duration_ms: Date.now() - startedAt.current,
        });
      }
    },
    [posthog],
  );

  if (loadError) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Couldn&apos;t load the registration form</Text>
        <Text style={styles.muted}>{loadError}</Text>
        <View style={styles.row}>
          <Button title="Try again" onPress={reloadFlow} />
        </View>
      </View>
    );
  }

  if (!flow) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const step = flow.steps[stepIndex];
  const isLast = stepIndex === flow.steps.length - 1;

  function setAnswer(key: string, value: AnswerValue) {
    setAnswers((a) => ({ ...a, [key]: value }));
    setErrors((e) => {
      if (!e[key]) return e;
      const { [key]: _removed, ...rest } = e;
      return rest;
    });
  }

  function goNext() {
    if (!flow) return;
    const stepErrors = validateFields(step.fields, answers);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      trackSignup(posthog, SignupEvents.validationError, flow.variant, {
        step_id: step.id,
        step_index: stepIndex,
        error_fields: Object.keys(stepErrors),
      });
      return;
    }

    trackSignup(posthog, SignupEvents.stepCompleted, flow.variant, {
      step_id: step.id,
      step_index: stepIndex,
      time_on_step_ms: elapsedSince(stepStartedAt.current),
    });

    if (isLast) void submit();
    else setStepIndex((i) => i + 1);
  }

  function goBack() {
    if (!flow) return;
    if (stepIndex === 0) {
      router.back();
      return;
    }
    trackSignup(posthog, SignupEvents.stepBack, flow.variant, { step_id: step.id, step_index: stepIndex });
    setErrors({});
    setStepIndex((i) => i - 1);
  }

  async function submit() {
    if (!flow) return;
    setSubmitting(true);
    setSubmitError(null);
    const durationMs = Date.now() - startedAt.current;
    trackSignup(posthog, SignupEvents.submitted, flow.variant, { duration_ms: durationMs });

    try {
      const result = await createRegistration({
        distinctId: posthog?.getDistinctId() ?? 'anonymous',
        variant: flow.variant,
        answers,
        durationMs,
      });
      completed.current = true;
      trackSignup(posthog, SignupEvents.completed, flow.variant, {
        duration_ms: durationMs,
        registration_id: result.id,
      });
      router.replace({
        pathname: '/success',
        params: {
          code: result.confirmationCode,
          visitDate: String(answers.visitDate ?? ''),
          timeSlot: String(answers.timeSlot ?? ''),
        },
      });
    } catch (err) {
      const apiError = err instanceof ApiError ? err : null;
      trackSignup(posthog, SignupEvents.submitFailed, flow.variant, {
        status: apiError?.status ?? 0,
        error_fields: apiError ? Object.keys(apiError.fieldErrors) : [],
      });

      if (apiError?.status === 409) {
        // PostHog now assigns another variant (e.g. the flag changed): start over.
        setSubmitError(null);
        await reloadFlow();
        return;
      }

      if (apiError?.status === 400 && Object.keys(apiError.fieldErrors).length > 0) {
        // Jump back to the first step with a server-side error.
        const fieldErrors = apiError.fieldErrors;
        const firstBadStep = flow.steps.findIndex((s) => s.fields.some((f) => fieldErrors[f.key]));
        setErrors(fieldErrors);
        if (firstBadStep >= 0) setStepIndex(firstBadStep);
        return;
      }

      setSubmitError(apiError?.message ?? 'Something went wrong, please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.flex} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={100}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <StepIndicator current={stepIndex} total={flow.steps.length} />

          <View style={styles.header}>
            <Text style={styles.title}>{step.title}</Text>
            <Text style={styles.muted}>{step.subtitle}</Text>
          </View>

          {step.id === 'confirm' && <Summary flow={flow} answers={answers} />}

          {step.fields.map((field) => (
            <FormField
              key={field.key}
              field={field}
              value={answers[field.key]}
              error={errors[field.key]}
              onChange={(v) => setAnswer(field.key, v)}
            />
          ))}

          {submitError && <Text style={styles.submitError}>{submitError}</Text>}

          {__DEV__ && (
            <Text style={styles.devHint}>
              Variant: {flow.variant} ({flow.source})
            </Text>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <Button title="Back" variant="secondary" onPress={goBack} disabled={submitting} />
          <Button title={isLast ? 'Register' : 'Continue'} onPress={goNext} loading={submitting} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Review of everything entered in the previous steps. */
function Summary({ flow, answers }: { flow: SignupFlow; answers: Answers }) {
  const display = (field: FieldDefinition) => {
    const v = answers[field.key];
    if (v === undefined || v === '') return '–';
    if (field.type === 'select') return field.options?.find((o) => o.value === v)?.label ?? String(v);
    return String(v);
  };

  const fields = flow.steps.filter((s) => s.id !== 'confirm').flatMap((s) => s.fields);
  return (
    <View style={styles.summary}>
      {fields.map((field) => (
        <View key={field.key} style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>{field.label}</Text>
          <Text style={styles.summaryValue}>{display(field)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', alignSelf: 'stretch' },
  content: { padding: spacing.lg, gap: spacing.md },
  header: { marginTop: spacing.sm, marginBottom: spacing.sm, gap: spacing.xs },
  title: { fontSize: 26, fontWeight: '800', color: colors.text },
  muted: { color: colors.muted, fontSize: 15, textAlign: 'left' },
  errorTitle: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center' },
  submitError: { color: colors.error, fontSize: 14 },
  devHint: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  summary: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  summaryLabel: { color: colors.muted, fontSize: 14, flexShrink: 1 },
  summaryValue: { color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
});
