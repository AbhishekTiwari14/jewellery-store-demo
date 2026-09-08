# Zero-cost deployment and provider setup

This document describes the retained Vercel alternative. For the current Cloudflare + three-service Google Cloud Run target, use the [Cloud Run deployment runbook](cloud-run-deployment.md).

Create three Vercel projects from this monorepo and set Root Directory to `apps/storefront`, `apps/admin`, and `apps/api` respectively. Each application contains its own `vercel.json`. In each project's Root Directory settings, keep **Include source files outside of the Root Directory** enabled so Vercel can install and build the shared workspace packages. Vercel recommends a separate project per monorepo directory. The zero-cost target is suitable for demonstrations, not an uptime or throughput commitment.

## Environment matrix

API: `NODE_ENV=production`, `DEMO_MODE=true`, private `DEMO_OWNER_PASSWORD`, `MONGODB_URI`, exact `CORS_ALLOWED_ORIGINS`, `STOREFRONT_URL`, random `ORDER_ACCESS_TOKEN_SECRET` (32+ characters), random `CRON_SECRET` (16+ characters), `TRUST_PROXY_HOPS=1`, and `PAYMENT_MODE=demo` or `razorpay_test`.

Storefront: `NEXT_PUBLIC_API_URL=https://<api-project>` and optional `NEXT_PUBLIC_MIXPANEL_TOKEN`.

Admin: `NEXT_PUBLIC_API_URL=https://<api-project>`.

Never copy API secrets into a `NEXT_PUBLIC_*` variable. Use separate Preview and Production values. Set API CORS to the exact deployed storefront and admin origins, comma-separated and without paths.

## MongoDB Atlas

1. Create a free/shared Atlas deployment and a dedicated database user; Atlas application users and database users are different.
2. Give the application user only the target demo database permissions. Use a generated password and URL-encode special characters in the connection URI.
3. Add only required source networks to Atlas Network Access. Serverless egress may require a broader entry for the demo; this is a demo compromise and should be replaced with private networking or stable egress for production.
4. Copy the `mongodb+srv://` application connection string into API `MONGODB_URI` and append the database name.
5. Deploy the API, confirm `/api/v1/ready`, then run `db:seed` from a trusted local environment pointed at the demo database. Never run reset against a production brand.

Atlas requires both an IP access-list entry and a database user: [Atlas connection guidance](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/).

## Mixpanel (optional)

Create a demo project and use its project token for API `MIXPANEL_TOKEN` and storefront `NEXT_PUBLIC_MIXPANEL_TOKEN`. The browser adapter activates only after consent. Do not send email, phone, address, payment identifiers or free-form private fields. Omitting both variables keeps analytics first-party in MongoDB.

## Resend (optional)

Verify a sending domain, create a sending-only API key, then set API `RESEND_API_KEY` and `RESEND_FROM_EMAIL`. Configure both or neither. Keep report recipients fictional in demos. Resend supports sending-only keys and verified-domain senders: [Resend API keys](https://resend.com/docs/api-reference/api-keys/create-api-key) and [sender setup](https://resend.com/docs/knowledge-base/how-do-I-create-an-email-address-or-sender-in-resend).

## Cloudinary (optional)

Create a demo product environment and set API `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. Configure all three or none. The secret remains server-only; uploads are authorized by the API and validated for type/size. Cloudinary documents the credentials and secret boundary in [its credential guide](https://cloudinary.com/documentation/developer_onboarding_faq_find_credentials).

## Razorpay Test Mode (optional)

Select Test Mode, generate an `rzp_test_` key, set `PAYMENT_MODE=razorpay_test`, and add all three API variables: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Configure `https://<api-project>/api/v1/webhooks/razorpay` for `payment.authorized`, `payment.captured`, `payment.failed`, and `order.paid`. Enable automatic capture for the demonstrated flow. Use only fictional test checkout information. Follow the repository's [manual verification](razorpay-test-mode.md) and Razorpay's [Test Mode guide](https://razorpay.com/docs/payments/quickstart/).

## Cron

Set the same random `CRON_SECRET` only on the API project. Vercel sends it as `Authorization: Bearer <secret>` to the daily cron endpoint. Verify the Cron Jobs dashboard after deployment and inspect Admin Automation status after the first run. See [Vercel cron security](https://vercel.com/docs/cron-jobs/manage-cron-jobs).

## Deployment verification

Check API health/readiness, storefront brand loading, viewer login, owner login, CORS rejection from an unlisted origin, one demo checkout, webhook replay idempotency when enabled, media upload when enabled, analytics consent denial/acceptance, manual report generation/download, and cron authorization rejection without the secret.
