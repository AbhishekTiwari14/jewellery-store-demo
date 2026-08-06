# Jewellery Commerce Demo

White-label jewellery commerce demonstration built as a pnpm/Turborepo monorepo with separate storefront, admin, and API applications.

## Prerequisites

- Node.js 20.9 or newer
- Corepack (included with supported Node.js installations)

## Setup

```bash
corepack enable
corepack pnpm install
```

Copy `.env.example` to `.env`. The API loads this root file for local development and validates its values before startup. No external credentials are required through Step 3.

## Run locally

```bash
corepack pnpm dev
```

The services are available at:

- Storefront: <http://localhost:3000>
- Admin: <http://localhost:3001>
- API health: <http://localhost:4000/api/v1/health>
- API readiness: <http://localhost:4000/api/v1/ready>

Stop all development servers with `Ctrl+C`. The same command can be run again safely.

## Quality gates

```bash
corepack pnpm test
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm build
```

## Workspace layout

```text
apps/
  storefront/  Public Next.js application
  admin/       Private Next.js application shell
  api/         Express API
packages/
  contracts/   Shared validation and transport contracts
  config/      Shared configuration contracts
  analytics/   Shared analytics definitions
  reporting/   Shared reporting definitions
  ui/          Shared presentation primitives
```

## Shared foundations

Step 2 adds stable public entry points for:

- API success/failure envelopes and shared error codes in `@jewellery/contracts`
- Zod-backed commerce status values and safe integer-paise INR helpers in `@jewellery/contracts`
- Public brand theme, contact, feature-flag, and configuration schemas in `@jewellery/config`
- Analytics event-name constants in `@jewellery/analytics`

Both Next.js applications consume the shared `BrandConfig` type and render a price formatted from validated integer paise. Database models and API business routes remain intentionally absent.

## API foundation

The Express API validates environment values with Zod and applies request IDs, structured Pino logging with sensitive-header redaction, Helmet, an explicit CORS allowlist, a 1 MB JSON limit, and rate limiting. Successful and failed responses use shared envelopes under `/api/v1`; `/health` remains as a compatibility alias.

`POST /api/v1/webhooks/razorpay` is deliberately mounted with a 256 KB raw body before the JSON parser. It returns `501 NOT_IMPLEMENTED` until the Razorpay Test Mode step and does not process payments.

The Vercel-compatible entry point is `apps/api/api/index.ts`. MongoDB is not connected yet, so readiness reports only that the API process is ready.
