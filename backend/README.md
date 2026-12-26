# Backend: NestJS signup API

Evaluates the PostHog feature flag `reichstag-signup-flow` and serves the matching signup variant. See the [root README](../README.md).

```bash
cp .env.example .env   # add POSTHOG_PROJECT_API_KEY
npm install
npm run start:dev      # http://localhost:3000
npm test               # unit tests
npm run test:e2e       # e2e tests (no PostHog keys needed)
```
