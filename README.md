# Jewellery Commerce Demo

White-label jewellery commerce demonstration built as a pnpm/Turborepo monorepo. Step 1 provides runnable storefront, admin, and API foundations without commerce or persistence logic.

## Prerequisites

- Node.js 20.9 or newer
- Corepack (included with supported Node.js installations)

## Setup

```bash
corepack enable
corepack pnpm install
```

Copy `.env.example` to `.env` if you want to override the API port. No secrets are required in Step 1.

## Run locally

```bash
corepack pnpm dev
```

The services are available at:

- Storefront: <http://localhost:3000>
- Admin: <http://localhost:3001>
- API health: <http://localhost:4000/health>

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
