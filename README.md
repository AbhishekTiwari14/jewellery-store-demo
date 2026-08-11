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

Copy `.env.example` to `.env`. The API loads this root file for local development and validates its values before startup. Step 4 requires either a local MongoDB instance or a MongoDB Atlas connection string in `MONGODB_URI`; production never falls back to the local URI.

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
corepack pnpm test:e2e
```

## Demo database

Demo database commands are available only when `DEMO_MODE=true`:

```bash
corepack pnpm db:seed
corepack pnpm db:reset-demo
```

`db:seed` creates or updates the fictional catalogue without overwriting existing inventory balances. `db:reset-demo` removes only records belonging to the deterministic `lunarae-jewellery-demo` brand and recreates the complete dataset. It is safe to run repeatedly against a demo database but must not be enabled for a production brand.

The seed contains four collections, 16 products, 32 variants with separate inventory items, opening inventory ledger entries, and one owner account. The explicitly fictional demo credentials printed by either seed command are:

- Email: `owner@lunarae.example`
- Password: `LunaraeDemo!2026`

Only the bcrypt password hash is stored in MongoDB.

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

Production startup requires `CORS_ALLOWED_ORIGINS`. Set it to the deployed storefront and admin origins separated by commas, for example `https://shop.example.com,https://admin.example.com`. Values must be exact HTTP(S) origins; credentials, paths, queries, fragments, and wildcards are rejected during startup. Local development defaults to ports 3000 and 3001.

`TRUST_PROXY_HOPS` defaults to `0` outside production. In production, set it explicitly to the exact number of trusted reverse proxies between the client and Express; an incorrect value can make IP-based rate limiting unfair or bypassable. The current limiter uses process-local memory, so its counters are suitable for this demo but are not shared across multiple serverless instances.

`POST /api/v1/webhooks/razorpay` is deliberately mounted with a 256 KB raw body before the JSON parser and remains covered by the API rate limiter. It returns `501 NOT_IMPLEMENTED` until the Razorpay Test Mode step and does not process payments. Other methods return `405 METHOD_NOT_ALLOWED` with `Allow: POST`, so opening the webhook URL in a browser does not look like a missing route.

The Vercel-compatible entry point is `apps/api/api/index.ts`. Local and Vercel entry points use the cached Mongoose connection. `/api/v1/health` reports process liveness, while `/api/v1/ready` returns `503 SERVICE_UNAVAILABLE` until MongoDB is connected.

## Report automation

Deploy the API as a Vercel project with `apps/api` as its Root Directory. Its `vercel.json` registers one daily invocation of `GET /api/v1/cron/daily` at `0 12 * * *` UTC. Configure a random `CRON_SECRET` of at least 16 characters in the API project; production environment validation fails closed without it, and the endpoint accepts only Vercel's `Authorization: Bearer <CRON_SECRET>` header.

Each invocation uses the cached MongoDB connection, claims one immutable UTC-day run key, releases expired reservations, fills the previous completed day rollup for every active brand, and evaluates due reports in that brand's IANA timezone. Daily reports cover the previous local day. Monday runs add the previous ISO week, and first-of-month runs add the previous calendar month. Report and email idempotency keys prevent duplicate snapshots or provider sends. Per-brand failures are recorded in `CronRun` and do not stop other brands. Owners can inspect automation status and retain manual generate, regenerate and resend controls in Admin Reports.

## Analytics and consent

Storefront analytics is first-party and opt-in. Until a visitor chooses **Allow analytics**, the browser creates no analytics identifiers and sends no analytics events. Accepted events are validated against the shared typed allowlist, stripped to the safe properties defined for that event, and stored through `POST /api/v1/analytics/events`. Browser requests cannot submit purchase values or trusted order events.

Mixpanel forwarding is optional. Set `NEXT_PUBLIC_MIXPANEL_TOKEN` on the storefront to forward consented browser events, and `MIXPANEL_TOKEN` on the API to forward server-authoritative paid/failed order events. Configure neither value to keep analytics entirely in MongoDB. Mixpanel delivery failures are logged and never change checkout state.

## White-label storefront shell

The Step 5 storefront loads `GET /api/v1/brand-config` on the server. The endpoint exposes only the shared public `BrandConfig` projection and the `DEMO_MODE` boolean; database-only brand fields never enter the browser response. Brand colours and typography become CSS variables used throughout the shell.

For local development, the storefront defaults to `http://localhost:4000`. Set `NEXT_PUBLIC_API_URL` in the storefront deployment environment to the deployed API origin. Production rendering fails closed with a useful global error state when this variable or the API response is invalid.

The shell includes the announcement bar, responsive keyboard-accessible navigation, mobile menu, trust strip, contact footer, loading/error states, dynamic metadata and an explicit demonstration-store disclosure.

## Public catalogue and discovery

Step 6 adds read-only public catalogue endpoints:

- `GET /api/v1/collections`
- `GET /api/v1/collections/:slug`
- `GET /api/v1/products`
- `GET /api/v1/products/:slug`

Product-list query values are validated by shared Zod contracts. Supported discovery options include page and page size, collection, category, material, colour, integer-paise price bounds, availability, featured and badge filters, text search, and explicit sort choices. Responses expose derived availability only; SKUs, inventory identifiers, stock counts and other operational data remain private.

The current replaceable search provider uses MongoDB's native text index, so it works with the Atlas free cluster used by the demo. The storefront supplies a catalogue-driven homepage, collection and search routes, responsive filter and sorting controls, pagination, and empty/loading/error states.

## Product detail and anonymous cart

Step 7 adds the variant-aware product detail experience and these anonymous cart endpoints:

- `GET /api/v1/cart`
- `POST /api/v1/cart/items`
- `PATCH /api/v1/cart/items/:variantId`
- `DELETE /api/v1/cart/items/:variantId`

The cart identifier is a cryptographically random opaque value held in an HttpOnly cookie. Local development uses `SameSite=Lax`; production uses `SameSite=None; Secure` for separately deployed storefront and API origins. The response never exposes the identifier. Cart mutations accept only validated variant IDs and quantities; the API reloads the current published product, image, price and derived availability before calculating line totals and subtotal. Items that later become unavailable remain visible for removal and do not contribute to the subtotal.

Cart activity does not reserve inventory or create inventory ledger movements. Reservation remains a checkout concern. Anonymous carts use a sliding 30-day expiry and MongoDB's existing TTL index.

`corepack pnpm test:e2e` runs the storefront commerce flows in installed Google Chrome. It creates a temporary in-memory MongoDB replica set and starts isolated API/storefront processes on ports 4010 and 3010; it does not read or modify the configured Atlas database. The local Chrome channel must be installed for this command.

## Inventory reservations and ledger

Step 8 adds a transaction-backed `InventoryService` for reserving, releasing, selling, returning and manually adjusting inventory. Currency remains unrelated to these mutations; quantities are validated integers, and available stock is always derived from `onHand - reserved`. Callers provide stable operation or reservation IDs so retries are idempotent.

Each successful stock mutation and its immutable `InventoryMovement` are committed in the same MongoDB transaction. Reservation attempts use a conditional atomic update requiring enough available stock, so concurrent callers cannot both reserve the final unit. Active reservations carry an expiry; releases and sale commits are idempotent terminal transitions. A sale commit refuses an expired reservation, while manual reductions cannot make on-hand stock lower than reserved stock.

Transactions require MongoDB Atlas or another replica-set deployment. The database concurrency tests start an isolated in-memory replica set and do not touch the configured database.

Expired reservations can be released manually with:

```bash
curl.exe -X POST http://localhost:4000/api/v1/inventory/reservations/release-expired -H "Content-Type: application/json" -d "{\"limit\":100}"
```

The body may also be `{}` to use the default batch size of 100; the maximum is 500. This endpoint only discovers and releases already-expired active reservations. It is intentionally not scheduled yet, and no checkout UI or public inventory mutation endpoints are included in Step 8. Authentication for manual operational triggers remains part of the later admin-auth work; until then, the global API rate limiter limits exposure.

## Guest checkout and demo payments

Step 9 adds `POST /api/v1/checkout` and a responsive storefront route at `/checkout`. The API reads the existing anonymous cart ID from its HttpOnly cookie, validates guest contact and Indian delivery-address fields, reloads every published variant, and calculates all prices, availability and totals from MongoDB. The request accepts no price, total, stock or payment-status fields.

Each client attempt supplies an opaque idempotency key. The resulting order stores an immutable request fingerprint and has unique indexes for both that key and its human-readable `ORD-YYYY-XXXXXXXXXX` number. Retries with identical details return the same order; reuse with different details returns a conflict. Successful orders convert the cart, while failed and cancelled attempts leave it available for another attempt.

`DemoPaymentProvider` is enabled only when `DEMO_MODE=true` and supports success, failure, pending and cancellation simulations. The checkout page prominently states that no real payment will be charged. Successful simulations commit each reserved sale before marking the order paid and confirmed. Failure and cancellation release reservations before marking the order cancelled. Pending simulations retain their 15-minute reservations for the existing manual expiry cleanup.

Shipping and tax are currently calculated by the server as zero. Discount codes are rejected because coupon configuration belongs to Step 16; the browser cannot choose a discount value. Checkout confirmation links, public order tracking and email belong to Step 10 and are intentionally absent.
