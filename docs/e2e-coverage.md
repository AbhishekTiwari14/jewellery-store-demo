# Critical-flow E2E coverage

Storefront Playwright covers catalogue browsing, search/filter/pagination, product variants/gallery, anonymous cart add/update/remove/persistence, successful and failed checkout, confirmation/tracking verification, analytics consent, accessibility landmarks, mobile navigation and security-header smoke checks.

Admin Playwright covers owner/viewer/marketing authentication, logout, expiry, revocation and forbidden access; responsive protected navigation; overview; product/collection lifecycle and preview; inventory adjustment/history/export; order fulfilment/cancel/refund/documents/export; discounts/content/settings; analytics/backfill; insights; reports/PDF/delivery/automation; and demo simulation/reset.

API integration/service tests cover environment validation, middleware envelopes, repositories/indexes, concurrent final-unit reservation, checkout idempotency/repricing, payment settlement, Razorpay signatures/webhook event uniqueness, email idempotency, analytics allowlists/rollups, deterministic insights/reports/cron/simulator, media validation and white-label propagation.

E2E runs are deterministic, serial, Chrome-based and use an isolated in-memory replica set. Provider network calls are mocked; manual provider verification remains in the release checklist.
