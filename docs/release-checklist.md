# Step 26 release checklist

## Required before demo release

- [ ] Typecheck, lint, unit/integration tests, builds and both Playwright suites pass.
- [ ] `git diff --check` and secret/debug scan are clean.
- [ ] Atlas contains only fictional demo data and a least-privilege application user.
- [ ] Storefront, admin and API Vercel projects use the documented root directories and environment matrix.
- [ ] Exact CORS origins, strong owner/order/cron secrets and `DEMO_MODE=true` are set.
- [ ] Public viewer login works and every attempted mutation returns 403.
- [ ] Owner password is private, unique and absent from logs/screenshare/source control.
- [ ] Health/readiness, seed, catalogue/cart/checkout/tracking and admin walkthrough pass.
- [ ] Optional Mixpanel/Resend/Cloudinary/Razorpay Test integrations are either verified or left unconfigured.
- [ ] Cron unauthorized/authorized behavior and automation status are verified.
- [ ] Demo banner and no-real-payment notice are visible.

## Known demo limitations

- No live payments; Razorpay is Test Mode only.
- Fictional Indian checkout with zero shipping/tax and no production tax engine.
- Process-local rate limiting and serverless cold starts/concurrency limits.
- Free-tier Atlas/Vercel/provider quotas, availability and network constraints.
- Chrome-only local E2E configuration; no full browser/device or screen-reader matrix.
- No independent penetration, privacy, legal, accounting or WCAG certification.
- Public viewer can see fictional operational data by design; never load real data.
- Console email fallback does not deliver; optional providers require separate accounts.
- Media URLs depend on external providers/sample images.
- Report PDFs are generated on demand and not retained as binaries.
- Search uses MongoDB text search rather than a relevance-tuned production engine.
- Live-payment reconciliation, disputes, chargebacks and production refunds are intentionally absent.
