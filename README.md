# Jewellery Commerce Demo

A strict-TypeScript, white-label jewellery commerce demonstration with a public Next.js storefront, protected Next.js admin application, Express API, MongoDB inventory ledger, demo/Razorpay Test payments, analytics, reports, automation and deterministic demo simulation.

This repository is demonstration software. It must use fictional customer data and does not support live payments.

## Local start

Prerequisites: Node.js 20.9+, Corepack, and MongoDB Atlas or a local replica set.

```bash
corepack pnpm install
corepack pnpm db:seed
corepack pnpm dev
```

Copy `.env.example` to `.env` first. Local URLs are storefront `http://localhost:3000`, admin `http://localhost:3001`, API `http://localhost:4000`, health `/api/v1/health`, and readiness `/api/v1/ready`.

The seed is repeatable and available only with `DEMO_MODE=true`. It creates a public read-only viewer (`viewer@lunarae.example` / `LunaraeViewer!2026`). The owner email is `owner@lunarae.example`; keep `DEMO_OWNER_PASSWORD` private. Production demo startup refuses to seed without an explicit owner password.

## Quality gates

```bash
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm test
corepack pnpm build
corepack pnpm test:e2e
```

E2E tests use an isolated in-memory MongoDB replica set and fictional fixtures. They do not touch the configured Atlas database.

## Workspace

- `apps/storefront`: public catalogue, cart, checkout, order confirmation/tracking and consented analytics.
- `apps/admin`: role-protected operations, catalogue, inventory, orders, analytics, insights, reports, settings and demo control.
- `apps/api`: validated HTTP API, repositories, services, providers, cron and Vercel function entry.
- `packages/contracts`, `config`, `analytics`, `reporting`, `ui`: shared strict contracts and domain utilities.

## Documentation

- [Google Cloud Run deployment runbook](docs/cloud-run-deployment.md)
- [Deployment and provider setup](docs/deployment.md)
- [Architecture](docs/architecture.md)
- [Demo walkthrough](docs/demo-walkthrough.md)
- [Security, privacy, accessibility, responsive and index reviews](docs/reviews.md)
- [E2E coverage matrix](docs/e2e-coverage.md)
- [Production migration checklist](docs/production-migration.md)
- [Release checklist and known limitations](docs/release-checklist.md)
- [Razorpay Test Mode verification](docs/razorpay-test-mode.md)

## Non-negotiable safety boundaries

- Currency is integer paise and pricing is recalculated by the API.
- Browser-supplied totals, stock, discounts and payment status are never trusted.
- `PAYMENT_MODE` accepts only `demo` and `razorpay_test`; `rzp_live_` keys are rejected.
- Demo-only seed/simulator/reset behavior requires `DEMO_MODE=true`.
- Never use real customer identity, address, payment or order data in this demo.
