# PostHog A/B testing: Reichstag visit signup

A React Native (Expo) app with a **4-step signup flow** for a free visit to the Reichstag dome in Berlin, plus a **NestJS API**. A PostHog multivariate feature flag picks one of **3 variants** of the same flow, with fewer or more fields, so we can measure which one converts best.

> Demo project. Not affiliated with the German Bundestag.

```
posthog-a-b-testing/
├── mobile/    Expo SDK 58 + Expo Router + posthog-react-native
└── backend/   NestJS 12 + posthog-node + Zod
```

## How it works

```
 App (posthog-react-native)                API (posthog-node)                 PostHog EU
 ─────────────────────────                 ──────────────────                 ──────────
 distinctId = posthog.getDistinctId()
 GET /signup/flow?distinctId=…  ─────────▶ getFeatureFlag('reichstag-signup-flow', id) ──▶ variant
                                ◀───────── { variant, steps[4] }  (fields per variant)
 render steps from the API, capture
 step_viewed / step_completed / …  ─────────────────────────────────────────────────────▶ events
 POST /signup/registrations     ─────────▶ re-evaluates flag, validates answers
                                           against that variant's schema, then
                                           capture('reichstag_signup_registered') ───────▶ goal event
```

- **The backend owns the variant.** It evaluates the flag for the app's distinct id and returns that variant's steps and fields. The app has no hard-coded form: it renders what the API returns ([`signup-variants.ts`](backend/src/signup/signup-variants.ts)).
- **The backend enforces the variant.** On submit it evaluates the flag again and validates the answers against that variant's strict schema. If the flag now gives a different variant, it returns `409` and the app reloads the flow. If PostHog can't be reached, it falls back to `control` for new flows and trusts the app's variant on submit.
- Every event carries `signup_variant` and `$feature/reichstag-signup-flow`, so PostHog can split any insight by variant.

### The 3 variants (same 4 steps: visitor → visit → security → confirm)

| Step | `control` (8 fields) | `minimal` (5 fields) | `extended` (15 fields) |
|---|---|---|---|
| 1. About you | first name, last name, email | full name, email | first name, last name, email, phone |
| 2. Your visit | date, time slot | date | date, time slot, group size, audio guide language |
| 3. Security check | date of birth, nationality | date of birth | date of birth, nationality, ID type, ID number |
| 4. Confirm | review + privacy consent | review + privacy consent | review + referral source, newsletter, privacy consent |

### Events

| Event | Sent by | When |
|---|---|---|
| `reichstag_signup_started` | app | flow loaded (includes `flag_source`, `field_count`) |
| `reichstag_signup_step_viewed` | app | each step shown (`step_id`, `step_index`) |
| `reichstag_signup_step_completed` | app | step passed validation (`time_on_step_ms`) |
| `reichstag_signup_validation_error` | app | step blocked by invalid fields (`error_fields`) |
| `reichstag_signup_step_back` | app | user went back a step |
| `reichstag_signup_submitted` / `_submit_failed` / `_completed` | app | submit lifecycle |
| `reichstag_signup_abandoned` | app | left the flow before finishing (`last_step_id`) |
| `reichstag_signup_registered` | **API** | registration saved: **use this as the experiment goal** |
| `reichstag_signup_rejected` | API | server-side validation failed |
| `$feature_flag_called` | app + API | exposure events PostHog experiments use |

## Setup

### 1. PostHog (project [419162](https://eu.posthog.com/project/419162), EU cloud)

1. Copy the **project API key** (`phc_…`) from *Settings → Project → Project API key*.
2. Create the experiment under **Experiments → New experiment**:
   - Feature flag key: `reichstag-signup-flow`
   - Variants: `control`, `minimal`, `extended` (split evenly, 33/33/34)
   - Primary metric: funnel or trend on **`reichstag_signup_registered`**
   - Secondary metrics (optional): funnel `reichstag_signup_started` → `reichstag_signup_step_completed` (step_id = security) → `reichstag_signup_registered`, plus counts of `reichstag_signup_abandoned`
3. Launch the experiment. Until you do, the flag isn't active and everyone gets the `control` fallback.
4. Optional: create a **personal API key** with *Feature flags: read* scope for local flag evaluation in the backend.

### 2. Backend

```bash
cd backend
cp .env.example .env      # set POSTHOG_PROJECT_API_KEY (and optionally POSTHOG_PERSONAL_API_KEY)
npm install
npm run start:dev         # http://localhost:3000, check GET /health → {"posthog": true}
```

### 3. Mobile app

```bash
cd mobile
cp .env.example .env.local   # set EXPO_PUBLIC_POSTHOG_API_KEY
npm install
npx expo start               # press i (iOS) or a (Android), or scan the QR code with Expo Go
```

The app calls the API on port 3000 of the machine running the Expo dev server. That works on simulators and on phones in the same Wi-Fi. Set `EXPO_PUBLIC_API_URL` to override it.

**Seeing the other variants:** in development the welcome screen shows the PostHog distinct id and a **Reset identity** button. A new anonymous id is bucketed again, so after a few resets you'll see all 3 variants. The signup screen shows the current variant in dev builds. You can also force a variant for a specific distinct id under the flag's release conditions in PostHog.

## Simulating traffic

With the backend running, this sends N simulated visitors through the real flow (PostHog picks the variant, the API validates the registration) and prints the split per variant:

```bash
cd backend
node --env-file=.env scripts/simulate-signups.mjs 100      # 100 visitors, all complete
node --env-file=.env scripts/simulate-signups.mjs 100 0.7  # 70% complete, the rest abandon at a random step
```

The completion rate is the same for every variant, so the script never fakes a winner. Simulated people have distinct ids starting with `sim-` and the person property `is_simulated = true`. Exclude them from real results, or reset the experiment before the real launch.

## API

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | `{ status, posthog }` |
| `GET` | `/signup/flow?distinctId=` | Variant and its 4 steps |
| `POST` | `/signup/registrations` | `{ distinctId, variant, answers, durationMs? }` → `201 { id, confirmationCode, variant }`, `400` field errors, `409` variant changed |
| `GET` | `/signup/registrations/:id` | Stored registration (in-memory, demo only) |

## Tests

```bash
cd backend && npm test && npm run test:e2e
cd mobile && npx tsc --noEmit && npx eslint src
```
