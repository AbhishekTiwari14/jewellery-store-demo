# Architecture notes

The browser applications consume shared Zod contracts. Express controllers translate HTTP only; services own business rules; repositories/models own persistence. Public and private brand DTOs are separate.

Storefront -> API -> services -> repositories -> MongoDB. Admin uses the same API with opaque revocable session cookies and permission middleware. External behavior is behind provider interfaces: payment, email, media storage, search and analytics forwarding.

Trust boundaries:

- Public browser input is untrusted and validated. Prices, totals, discounts, availability and payment state are recalculated or verified server-side.
- Admin identity is an opaque Secure HttpOnly cookie; only its SHA-256 hash is stored.
- Inventory uses atomic conditional updates, expiring reservations and immutable movement records.
- Razorpay signatures use server secrets and webhook verification uses the exact raw body. Event IDs are unique.
- Cron accepts only Vercel's bearer secret. Demo simulation/reset additionally requires owner permission and `DEMO_MODE=true`.

MongoDB holds operational state; it never stores PDF binaries. Reports store stable snapshots, PDFs are generated on demand, and email/provider attempts have idempotency records. Daily automation is one idempotent orchestrator and tolerates per-brand partial failure.

Vercel deployment consists of three projects. Next.js applications are independent frontends; the Express app is a Vercel function with a cached Mongoose connection. Process-local rate limits and serverless cold starts are accepted demo constraints.
