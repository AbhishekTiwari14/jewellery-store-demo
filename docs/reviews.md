# Hardening reviews

Reviewed 2026-08-12 against Step 26 scope.

## Security

Pass: shared Zod validation, Helmet, explicit CORS, JSON/raw limits, request IDs, login/global rate limits, Secure HttpOnly sessions, hashed tokens, RBAC, server-authoritative pricing, signed Razorpay responses/raw webhooks, idempotency, DEMO_MODE gates and cron bearer authentication. Pino now redacts authorization, cookies, passwords, payment signatures, tokens/hashes and provider secrets. Public viewer permissions are all read-only.

Accepted demo risks: rate limiting is process-local; Atlas may need broad serverless network access; no WAF/bot management; provider secrets require dashboard rotation; no formal penetration test. Production must add distributed limiting, secret rotation/alerting and managed perimeter controls.

## Privacy

Pass: analytics property allowlist strips contact/payment fields; consent precedes browser identifiers; public catalogue excludes SKU/stock; admin sessions store hashes; logs redact secrets; tests and seed data use `.example` identities and fictional addresses. Public viewer is for demo records only.

Rules: never import real customers, never use real report recipients, periodically reset demo records, and delete provider-side test artifacts. Production requires retention/deletion policies, privacy notices, data-subject workflows, vendor DPAs and jurisdiction review.

## Accessibility

Reviewed semantic landmarks, labels, headings, keyboard-operable menus/dialog-like drawers, focusable controls, visible error/status messages and colour contrast validation in Brand Settings. Playwright adds mobile landmark/menu keyboard smoke coverage. Component tests cover major interactive controls.

Remaining: no independent WCAG audit, screen-reader matrix or automated axe suite. Production target is WCAG 2.2 AA with manual NVDA/VoiceOver, zoom/reflow, reduced-motion and full keyboard testing.

## Responsive

Storefront and admin are exercised at desktop and 390×844 mobile viewports. Navigation, filters, cart, checkout, dashboards and tables have responsive implementations. E2E asserts mobile navigation and no horizontal page overflow on the storefront home.

Remaining: expand device/browser matrix and verify long translated content before production.

## Query indexes

Reviewed model indexes against primary repository filters. Covered: unique brand slugs/SKUs/order numbers/idempotency keys, product text search, brand/status/date list queries, active session lookup plus TTL, cart/session expiries, reservation state/expiry, inventory SKU, analytics event idempotency/time, rollup/report period uniqueness, delivery idempotency, cron day uniqueness and Razorpay event/provider-order uniqueness.

Use Atlas Query Profiler/explain plans with realistic volume before production. Low-volume admin filters may still scan within one brand; add indexes only from observed query plans because excess indexes increase free-tier storage and write cost.
