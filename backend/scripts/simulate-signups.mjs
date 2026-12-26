#!/usr/bin/env node
/**
 * Simulates visitors going through the signup flow, end to end:
 *   1. GET /signup/flow       → the API asks PostHog for the variant (exposure event)
 *   2. app-side funnel events → sent straight to PostHog, like posthog-react-native would
 *   3. POST /signup/registrations with valid answers for that variant
 *                             → the API validates and sends `reichstag_signup_registered`
 *
 * Every simulated person gets the person property `is_simulated = true` and a
 * distinct id starting with `sim-`, so they can be filtered out of real results.
 *
 * Usage (backend must be running):
 *   node --env-file=.env scripts/simulate-signups.mjs [count=100] [completionRate=1]
 *
 * completionRate is the same for every variant on purpose: this script checks
 * traffic distribution and tracking, it must not fake a winner.
 */
import { randomUUID } from 'node:crypto';

const COUNT = Number(process.argv[2] ?? 100);
const COMPLETION_RATE = Number(process.argv[3] ?? 1);
const API_URL = process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;
const POSTHOG_KEY = process.env.POSTHOG_PROJECT_API_KEY;
const POSTHOG_HOST = process.env.POSTHOG_HOST ?? 'https://eu.i.posthog.com';
const FLAG_KEY = 'reichstag-signup-flow';

if (!POSTHOG_KEY) {
  console.error('POSTHOG_PROJECT_API_KEY is not set (run with --env-file=.env)');
  process.exit(1);
}

const FIRST = ['Anna', 'Lukas', 'Mia', 'Jonas', 'Lea', 'Felix', 'Emma', 'Paul', 'Sofia', 'Ben'];
const LAST = ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker'];
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const isoDate = (d) => d.toISOString().slice(0, 10);

function answerFor(field, person) {
  switch (field.type) {
    case 'text':
      if (field.key === 'firstName') return person.first;
      if (field.key === 'lastName') return person.last;
      if (field.key === 'fullName') return `${person.first} ${person.last}`;
      return `X${randInt(1000000, 9999999)}`;
    case 'email':
      return `${person.first}.${randInt(1, 9999)}@example.com`.toLowerCase().replace('ü', 'ue');
    case 'phone':
      return `+49 30 ${randInt(1000000, 9999999)}`;
    case 'number':
      return randInt(field.min ?? 1, field.max ?? 4);
    case 'select':
      return pick(field.options).value;
    case 'checkbox':
      return field.required ? true : Math.random() < 0.5;
    case 'date': {
      const d = new Date();
      if (field.dateRule === 'past') d.setUTCFullYear(randInt(1950, 2006), randInt(0, 11), randInt(1, 28));
      else d.setUTCDate(d.getUTCDate() + randInt(1, 60));
      return isoDate(d);
    }
  }
}

async function json(res) {
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

async function sendToPostHog(batch) {
  const res = await fetch(`${POSTHOG_HOST}/batch/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: POSTHOG_KEY, batch }),
  });
  if (!res.ok) throw new Error(`PostHog batch failed: ${res.status} ${await res.text()}`);
}

async function simulateVisitor(i) {
  const distinctId = `sim-${randomUUID()}`;
  const person = { first: pick(FIRST), last: pick(LAST) };

  const flow = await json(await fetch(`${API_URL}/signup/flow?distinctId=${distinctId}`));
  if (flow.status !== 200) throw new Error(`flow ${flow.status}`);
  const { variant, source, steps } = flow.body;

  // App-side events, with the same properties the app sends (src/lib/analytics.ts).
  const events = [];
  let t = Date.now() - 5 * 60_000 + i * 1000;
  const add = (event, props = {}) =>
    events.push({
      event,
      distinct_id: distinctId,
      timestamp: new Date((t += randInt(2_000, 20_000))).toISOString(),
      properties: {
        ...props,
        signup_variant: variant,
        [`$feature/${FLAG_KEY}`]: variant,
        simulated: true,
        $set: { is_simulated: true },
      },
    });

  const fieldCount = steps.reduce((n, s) => n + s.fields.length, 0);
  add('reichstag_signup_started', { flag_source: source, step_count: steps.length, field_count: fieldCount });

  const completes = Math.random() < COMPLETION_RATE;
  const lastStep = completes ? steps.length - 1 : randInt(0, steps.length - 1);
  const answers = {};
  for (const [index, step] of steps.entries()) {
    add('reichstag_signup_step_viewed', { step_id: step.id, step_index: index, step_field_count: step.fields.length });
    if (!completes && index === lastStep) {
      add('reichstag_signup_abandoned', { last_step_id: step.id, last_step_index: index });
      break;
    }
    for (const field of step.fields) answers[field.key] = answerFor(field, person);
    add('reichstag_signup_step_completed', { step_id: step.id, step_index: index, time_on_step_ms: randInt(5_000, 40_000) });
  }

  let registered = false;
  if (completes) {
    add('reichstag_signup_submitted');
    const reg = await json(
      await fetch(`${API_URL}/signup/registrations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ distinctId, variant, answers, durationMs: randInt(40_000, 180_000) }),
      }),
    );
    registered = reg.status === 201;
    if (registered) add('reichstag_signup_completed', { registration_id: reg.body.id });
    else add('reichstag_signup_submit_failed', { status: reg.status });
    if (!registered) console.warn(`  ${distinctId} (${variant}) rejected: ${JSON.stringify(reg.body)}`);
  }

  await sendToPostHog(events);
  return { variant, source, registered };
}

const results = [];
const CONCURRENCY = 5;
for (let i = 0; i < COUNT; i += CONCURRENCY) {
  const chunk = Array.from({ length: Math.min(CONCURRENCY, COUNT - i) }, (_, k) => simulateVisitor(i + k));
  results.push(...(await Promise.all(chunk)));
  process.stdout.write(`\r${results.length}/${COUNT} visitors simulated`);
}
console.log('\n');

const summary = {};
for (const r of results) {
  summary[r.variant] ??= { visitors: 0, registered: 0 };
  summary[r.variant].visitors++;
  if (r.registered) summary[r.variant].registered++;
}
console.table(
  Object.fromEntries(
    Object.entries(summary).map(([v, s]) => [
      v,
      { ...s, share: `${((s.visitors / results.length) * 100).toFixed(0)}%` },
    ]),
  ),
);
const fallbacks = results.filter((r) => r.source !== 'posthog').length;
if (fallbacks) console.warn(`${fallbacks} visitors got the fallback variant (flag not evaluated by PostHog)`);
