# Google Cloud Run deployment runbook

This is the production-container path for the current monorepo. Cloudflare remains DNS/proxy/CDN/SSL only; application execution stays in three normal Node.js Cloud Run services. The existing Vercel files are retained as an alternate deployment path and are not read by the Docker images.

## Readiness audit

### Works unchanged

- Both frontends use Next.js 16.3 App Router, React Server Components and normal Node runtime features supported by Cloud Run. There are no Server Actions, Next middleware, frontend API route dependencies or Edge runtime declarations.
- The Express app is already separated from its listener: `app.ts` constructs the app and `server.ts` owns database startup, listening and shutdown.
- Mongoose uses one process-level cached connection, so an active instance does not reconnect per request. Transactions, atomic inventory updates and immutable ledgers remain intact.
- Admin browser requests use `credentials: "include"`; the API uses an exact CORS allowlist. Host-only Secure HttpOnly admin cookies with `SameSite=Lax` work between HTTPS subdomains of the same registrable domain. The anonymous cart cookie remains Secure in production.
- Razorpay's webhook route and raw parser remain before `express.json`. Signature verification still receives the exact raw bytes.
- React-PDF, Cloudinary, Resend, Razorpay and Mixpanel use the Node runtime and outbound HTTPS. No persistent filesystem is required and PDFs remain in memory rather than MongoDB.
- The existing cron endpoint is authenticated and idempotent. There is no background scheduler or always-running worker in the container.
- `GET /health` and `GET /api/v1/health` are lightweight. `GET /api/v1/ready` additionally reflects database readiness.

### Changes made for Cloud Run

- The API requires platform-supplied `PORT` in production and listens on `0.0.0.0`. Local development still defaults to port 4000.
- Root `.env` loading is local-only. Production receives variables from Cloud Run and Secret Manager.
- Production Mongoose startup disables `autoIndex`, uses a maximum pool of 5, zero minimum connections and a 60-second idle limit. `pnpm db:indexes` explicitly creates all model indexes; seeding calls the same routine.
- Both Next apps emit standalone Node servers with monorepo tracing and expose dependency-free `/health` handlers.
- API-client timeouts tolerate a Cloud Run/API cold start. Transactional operations remain uncached.
- The blanket `force-dynamic` fetch override was replaced with Next's request-time `connection()` boundary so explicit fetch policies can take effect without build-time API calls. Collection list/detail responses revalidate for five minutes. Product list/detail remains `no-store` because its public DTO contains availability. Brand config remains `no-store` because it includes payment mode and feature switches, so pages using the common shell are still rendered dynamically.
- Three multi-stage Debian-slim Dockerfiles and a root `.dockerignore` support independent images.

### Deliberately unchanged

- The application remains Express + MongoDB/Mongoose + Next.js. It is not a Workers, vinext, Edge, D1 or serverless-function migration.
- Admin data is not cached. Cart, checkout, order access, payments, inventory-sensitive products and mutations remain dynamic.
- In-memory rate limiting remains. It is per Cloud Run instance, not a global brute-force limit. With the initial API maximum of two instances, it is useful but approximate; a production-grade global limiter would need shared infrastructure.
- `vercel.json` and the Vercel-compatible API handler remain harmless alternate-platform files. They are not copied into standalone runners.

## Important infrastructure decision: custom domains

Google currently recommends a global external Application Load Balancer for Cloud Run custom domains. Direct Cloud Run domain mapping is still Preview, is not recommended by Google for production, and is available only in selected regions. A CNAME from Cloudflare straight to a `run.app` hostname does not by itself authorize the custom `Host` header.

Choose one route before deployment:

1. **Cost-first demo:** deploy all services in a domain-mapping region such as `asia-southeast1`, create Cloud Run domain mappings, wait for Google-managed certificates, and then enable Cloudflare proxying. This can remain near zero but accepts the Preview/latency limitation.
2. **Production-grade:** deploy in the best Cloud Run region (for example `asia-south1` for Indian users) behind a global external Application Load Balancer with serverless NEGs, then point Cloudflare to the load balancer. This is Google's recommended domain path but adds load-balancer costs and is unlikely to stay at zero.

Do not add a Cloudflare Worker as an origin proxy: that would violate the chosen architecture.

References: [Cloud Run custom domains](https://cloud.google.com/run/docs/mapping-custom-domains), [Cloud Run container contract](https://cloud.google.com/run/docs/container-contract), and [Cloudflare Full (strict)](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/).

## Environment variable matrix

| Variable | Service | Secret? | Timing | Configure in |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | storefront, admin | No | Docker build time | `docker build --build-arg`; rebuild when changed |
| `NEXT_PUBLIC_MIXPANEL_TOKEN` | storefront | No; public project token | Docker build time, optional | Storefront build arg |
| `NODE_ENV` | all | No | Runtime | Image default/API env YAML (`production`) |
| `PORT` | all | No | Runtime | Injected by Cloud Run; never Secret Manager |
| `DEMO_MODE` | API | No | Runtime | API env YAML |
| `DEMO_OWNER_PASSWORD` | API | Yes | Runtime | Secret Manager; required for a production demo |
| `MONGODB_URI` | API | Yes | Runtime | Secret Manager |
| `CORS_ALLOWED_ORIGINS` | API | No | Runtime | API env YAML; exact storefront/admin origins |
| `STOREFRONT_URL` | API | No | Runtime | API env YAML; exact public storefront origin |
| `TRUST_PROXY_HOPS` | API | No | Runtime | API env YAML; validate after deploying |
| `LOG_LEVEL` | API | No | Runtime | API env YAML |
| `RATE_LIMIT_WINDOW_MS` | API | No | Runtime | API env YAML |
| `RATE_LIMIT_MAX` | API | No | Runtime | API env YAML |
| `ORDER_ACCESS_TOKEN_SECRET` | API | Yes | Runtime | Secret Manager; stable, random, 32+ characters |
| `CRON_SECRET` | API | Yes | Runtime | Secret Manager; same value in Scheduler header |
| `PAYMENT_MODE` | API | No | Runtime | API env YAML; `demo` or `razorpay_test` only |
| `RAZORPAY_KEY_ID` | API | No | Runtime, optional | Cloud Run env; Test Mode IDs only |
| `RAZORPAY_KEY_SECRET` | API | Yes | Runtime, optional | Secret Manager |
| `RAZORPAY_WEBHOOK_SECRET` | API | Yes | Runtime, optional | Secret Manager |
| `RESEND_API_KEY` | API | Yes | Runtime, optional | Secret Manager |
| `RESEND_FROM_EMAIL` | API | No | Runtime, optional | Cloud Run env; verified sender |
| `CLOUDINARY_CLOUD_NAME` | API | No | Runtime, optional | Cloud Run env |
| `CLOUDINARY_API_KEY` | API | No | Runtime, optional | Cloud Run env |
| `CLOUDINARY_API_SECRET` | API | Yes | Runtime, optional | Secret Manager |
| `MIXPANEL_TOKEN` | API | No; project token | Runtime, optional | Cloud Run env |
| `NEXT_DIST_DIR` | Next apps | No | Local test/build only | Leave unset in Cloud Run |

Never place an API secret in a `NEXT_PUBLIC_*` variable. Build-time public variables are embedded in browser assets and cannot be changed without rebuilding the image.

## Initial service sizing

| Service | CPU | Memory | Concurrency | Min | Max | Timeout |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| storefront | 1 vCPU | 512 MiB | 40 | 0 | 2 | 60 s |
| admin | 1 vCPU | 512 MiB | 20 | 0 | 1 | 60 s |
| API | 1 vCPU | 1 GiB | 10 | 0 | 2 | 300 s |

Use request-based billing (the default; `--cpu-throttling`). The API gets 1 GiB because PDF generation is buffered in memory. Low API concurrency limits overlapping PDFs and MongoDB work; two API instances with five connections each stay deliberately conservative for Atlas Free. Monitor latency, memory and connection counts before raising any values. Cloud Run can briefly exceed a maximum during revision rollout, so do not size the database to exactly the nominal maximum.

Do not add HTTP liveness probes solely for this demo: current Cloud Run health-probe behavior requires instance-based billing. Cloud Run's normal container startup check plus the lightweight `/health` endpoints is sufficient initially.

## Build and test locally

From the repository root in PowerShell:

```powershell
corepack pnpm install --frozen-lockfile
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm test
corepack pnpm build

docker build --file apps/storefront/Dockerfile `
  --build-arg NEXT_PUBLIC_API_URL=https://api.example.com `
  --tag jewellery-storefront:local .

docker build --file apps/admin/Dockerfile `
  --build-arg NEXT_PUBLIC_API_URL=https://api.example.com `
  --tag jewellery-admin:local .

docker build --file apps/api/Dockerfile --tag jewellery-api:local .
```

Optional local container smoke tests:

```powershell
docker run --rm --publish 8080:8080 jewellery-storefront:local
curl.exe http://localhost:8080/health

docker run --rm --publish 8081:8080 jewellery-admin:local
curl.exe http://localhost:8081/health
```

The API container needs its full environment and a reachable MongoDB URI before it starts. Do not pass the repository `.env` if it contains development URLs or exposed credentials.

## Google Cloud preparation

These commands create infrastructure; run them yourself only after selecting the correct project and billing account.

```powershell
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
$region = "asia-southeast1"
$repository = "jewellery-commerce"

gcloud services enable run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com cloudscheduler.googleapis.com
gcloud artifacts repositories create $repository --repository-format=docker --location=$region
gcloud auth configure-docker "$region-docker.pkg.dev"
```

Use `asia-southeast1` only for the cost-first direct-domain-mapping route. For the load-balancer route, choose a Cloud Run/Atlas region based on users and data residency, and keep Artifact Registry in that same region.

Create secrets without putting values in source control. In PowerShell, repeat this pattern for `mongodb-uri`, `order-access-token-secret`, `cron-secret`, and `demo-owner-password`:

```powershell
$secretValue = Read-Host "Secret value"
$secretFile = New-TemporaryFile
Set-Content -LiteralPath $secretFile -Value $secretValue -NoNewline
gcloud secrets create mongodb-uri --data-file=$secretFile
Remove-Item -LiteralPath $secretFile
Remove-Variable secretFile,secretValue
```

For an existing secret, add a version instead:

```powershell
$secretValue = Read-Host "New secret value"
$secretFile = New-TemporaryFile
Set-Content -LiteralPath $secretFile -Value $secretValue -NoNewline
gcloud secrets versions add mongodb-uri --data-file=$secretFile
Remove-Item -LiteralPath $secretFile
Remove-Variable secretFile,secretValue
```

Grant the Cloud Run runtime service account `roles/secretmanager.secretAccessor` only for the secrets it needs. Optional provider secrets can be added later.

## Tag, push and deploy

Set values and build images from the repository root. Use an immutable tag rather than `latest`:

```powershell
$projectId = gcloud config get-value project
$region = "asia-southeast1"
$repository = "jewellery-commerce"
$tag = git rev-parse --short HEAD
$registry = "$region-docker.pkg.dev/$projectId/$repository"

docker build --file apps/storefront/Dockerfile `
  --build-arg NEXT_PUBLIC_API_URL=https://api.example.com `
  --tag "$registry/storefront:$tag" .
docker build --file apps/admin/Dockerfile `
  --build-arg NEXT_PUBLIC_API_URL=https://api.example.com `
  --tag "$registry/admin:$tag" .
docker build --file apps/api/Dockerfile --tag "$registry/api:$tag" .

docker push "$registry/storefront:$tag"
docker push "$registry/admin:$tag"
docker push "$registry/api:$tag"
```

Copy `deploy/cloud-run/api.env.example.yaml` to an untracked location and replace only the example origins. Then deploy:

```powershell
gcloud run deploy jewellery-api `
  --image "$registry/api:$tag" `
  --region $region `
  --allow-unauthenticated `
  --port 8080 `
  --cpu 1 `
  --memory 1Gi `
  --concurrency 10 `
  --min 0 `
  --max 2 `
  --timeout 300 `
  --cpu-throttling `
  --env-vars-file C:\secure\api.env.yaml `
  --set-secrets "MONGODB_URI=mongodb-uri:latest,ORDER_ACCESS_TOKEN_SECRET=order-access-token-secret:latest,CRON_SECRET=cron-secret:latest,DEMO_OWNER_PASSWORD=demo-owner-password:latest"

gcloud run deploy jewellery-storefront `
  --image "$registry/storefront:$tag" `
  --region $region `
  --allow-unauthenticated `
  --port 8080 `
  --cpu 1 `
  --memory 512Mi `
  --concurrency 40 `
  --min 0 `
  --max 2 `
  --timeout 60 `
  --cpu-throttling

gcloud run deploy jewellery-admin `
  --image "$registry/admin:$tag" `
  --region $region `
  --allow-unauthenticated `
  --port 8080 `
  --cpu 1 `
  --memory 512Mi `
  --concurrency 20 `
  --min 0 `
  --max 1 `
  --timeout 60 `
  --cpu-throttling
```

The admin service must remain publicly reachable for browser login to work; authorization is enforced by the API. Google IAM-only ingress would change the current client workflow and is not enabled here.

## Database preparation

Atlas Free requires a database user and an IP access-list entry. Cloud Run uses a dynamic outbound IP pool by default. For a cost-first demo, allowing `0.0.0.0/0` in Atlas may be necessary; compensate with a unique least-privilege database user, a strong rotated password, TLS, and the application authentication boundaries. This is not the preferred production network posture.

A stable Cloud Run egress IP requires Direct VPC egress plus a static address and Cloud NAT. That improves the Atlas allowlist but introduces ongoing networking cost. Atlas Free also lacks private endpoints. See [Cloud Run static outbound IP](https://cloud.google.com/run/docs/configuring/static-outbound-ip) and [Atlas Free limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/).

Before serving traffic, explicitly create indexes. Run the built image from a trusted machine using an untracked production env file:

```powershell
docker run --rm --env-file C:\secure\api-runtime.env `
  --entrypoint node "$registry/api:$tag" `
  apps/api/dist/src/scripts/ensure-indexes.js
```

For this fictional demo, seed once after indexes are ready:

```powershell
docker run --rm --env-file C:\secure\api-runtime.env `
  --entrypoint node "$registry/api:$tag" `
  apps/api/dist/src/scripts/seed.js
```

The env file must include `NODE_ENV=production`, `PORT=8080`, all production-required API variables, and secrets. Never run `db:reset-demo` against a database containing data you intend to preserve.

## Cloudflare DNS and SSL

Target topology:

```text
example.com       -> storefront Cloud Run custom endpoint
admin.example.com -> admin Cloud Run custom endpoint
api.example.com   -> API Cloud Run custom endpoint
```

For direct Cloud Run domain mapping, map each hostname in Cloud Run first. Add the DNS records Google displays with Cloudflare proxying disabled until Google provisions each certificate. Then enable the orange-cloud proxy and set SSL/TLS to **Full (strict)**. Never use Flexible SSL.

Initial cache/security rules:

- Cache `/_next/static/*` with its immutable headers. Cloudinary serves product media directly.
- Bypass cache for `api.example.com/*`, `admin.example.com/*`, HTML/RSC responses, cart, checkout, order, payment, webhook and cron paths.
- Do not add a “Cache Everything” rule initially. The storefront's Next data cache already handles the safe collection revalidation.
- Disable transformations such as Rocket Loader until the checkout and admin flows have been retested.
- Keep the `run.app` URLs private from normal navigation, but understand that “unlisted” is not an access control. Direct-origin blocking needs the recommended load-balancer/origin-auth design.

`TRUST_PROXY_HOPS` is topology-sensitive. Start at `1`, inspect API request logs through both the Cloudflare hostname and the direct `run.app` URL, and verify `req.ip` before raising it. Trusting extra hops while the public origin is directly reachable can allow spoofed forwarding headers. The current request IDs are server-generated and do not trust browser IDs.

## Google Cloud Scheduler

Keep one daily HTTP job; one job is within Cloud Scheduler's three-jobs-per-billing-account free allowance. Target the API's `run.app` cron URL directly so automation does not depend on Cloudflare DNS. The endpoint requires the exact `Authorization: Bearer <CRON_SECRET>` value and records idempotent cron runs.

```powershell
$cronSecret = Read-Host "CRON_SECRET"
gcloud scheduler jobs create http jewellery-daily `
  --location $region `
  --schedule "5 0 * * *" `
  --time-zone "Etc/UTC" `
  --uri "https://YOUR_API_RUN_APP_URL/api/v1/cron/daily" `
  --http-method GET `
  --headers "Authorization=Bearer $cronSecret" `
  --attempt-deadline 30m
Remove-Variable cronSecret
```

The secret is stored in Scheduler job configuration and is visible to principals allowed to inspect the job. Restrict Scheduler IAM, rotate the secret if exposed, and do not paste it into tickets or logs. OIDC would require a separate Google identity-verification path; it is not silently substituted for the existing secret contract.

## Provider setup

- **Cloudinary:** set cloud name/API key as API runtime variables and the API secret through Secret Manager. Uploads are validated and authorized; the Cloud Run filesystem is not used for persistence.
- **Resend:** verify the sender domain, store the API key in Secret Manager and set the matching from-address. Without both variables, the console provider remains active.
- **Razorpay:** use Test Mode only, store its key secret/webhook secret in Secret Manager, set the Test key ID and change `PAYMENT_MODE` to `razorpay_test`. Point the webhook at `https://api.example.com/api/v1/webhooks/razorpay`. The raw-body regression tests protect parser order.
- **Mixpanel:** optional. Configure the API project token at runtime and the public storefront token at build time. Browser forwarding remains consent-gated.

## Post-deployment verification

Run in this order:

1. `GET https://API_RUN_APP_URL/health` returns 200 without config disclosure.
2. `GET https://API_RUN_APP_URL/api/v1/ready` returns 200 after Atlas connects.
3. Frontend `/health` endpoints return 200, then storefront home renders seeded configuration.
4. Verify Cloudflare hostnames, certificates and Full (strict), then update CORS/build-time API URLs if final hostnames changed and rebuild both frontends.
5. Log in as viewer and owner; verify the Secure HttpOnly cookie is on the API host and admin requests include credentials.
6. Confirm an unlisted `Origin` receives 403 and both listed origins work.
7. Browse/search/filter, add/update/remove cart, complete demo success/failure checkout, and track the fictional order.
8. Generate/download/email a report; watch API memory and latency during PDF rendering.
9. If enabled, upload/delete a Cloudinary image, send a Resend email, and complete/replay a Razorpay Test webhook.
10. Invoke the cron endpoint without a secret (401), with a wrong secret (401), and through Scheduler (200). Confirm duplicate invocation remains idempotent in Admin Automation.
11. Check Cloud Logging for secrets/PII, Atlas connection count, Cloud Run instance count, error rate and billing alerts.

## Scale-to-zero and cost risks

- A cold storefront request can cold-start both Next and the API, then open Atlas. Timeouts were increased, but first-request latency remains visible. Atlas Free pauses after prolonged inactivity; resume it before a scheduled demonstration.
- Dynamic homepage/product rendering and live availability still invoke the API and database. Only collection merchandising is revalidated. This preserves correctness at the cost of some cold starts.
- Artifact Registry includes only a small free storage allowance. Three Debian images plus retained tags can exceed it; configure cleanup and keep only required immutable releases.
- Cloud Run compute/request/network usage, Cloud Logging volume, builds and cross-region egress can exceed free allowances. Set budgets/alerts; budgets notify and do not normally hard-stop spend.
- A global load balancer, Cloud NAT/static egress, minimum instances, instance-based billing, vulnerability scanning and paid Atlas/provider plans create charges even at low traffic.
- Cloud Scheduler has three free jobs per billing account; paused jobs still count.
- Atlas Free is limited to 0.5 GB, 500 connections, 100 operations/second and no backups/private endpoints. It is appropriate for this fictional low-traffic demo, not a production durability/SLA commitment.
- In-memory rate limits reset on cold starts and are multiplied by instance count. Keep the API max low and review login audits; introduce a shared limiter only when the threat/traffic level justifies its cost.
- PDF/report requests are synchronous. Repeated large reports can consume memory and request time; the current max/concurrency limits constrain the blast radius.

## Security release gate

- Rotate the MongoDB database-user password and any order-access secret that appeared in prior conversations, terminals or screenshots. Do not reuse them in Google Secret Manager.
- Confirm `git grep` finds no secret values. Only variable names and safe examples may be tracked.
- Keep Atlas permissions limited to the single application database; never use an Atlas owner credential in `MONGODB_URI`.
- Use fictional customer/order data only. This demo does not enable live payment keys.
- Confirm API logs redact authorization, cookies, passwords, provider secrets and payment signatures; keep `LOG_LEVEL=info` or stricter.
- Restrict Google IAM for Cloud Run deployers, service accounts, Secret Manager, Scheduler and Artifact Registry.
- Add budget alerts before enabling public traffic.
