# syntax=docker/dockerfile:1.7
FROM node:24-bookworm-slim AS dependencies

RUN corepack enable && corepack prepare pnpm@11.20.0 --activate
WORKDIR /workspace

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/admin/package.json apps/admin/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/storefront/package.json apps/storefront/package.json
COPY packages/analytics/package.json packages/analytics/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/reporting/package.json packages/reporting/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm config set store-dir /pnpm/store && pnpm install --frozen-lockfile

FROM dependencies AS builder
COPY . .
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_MIXPANEL_TOKEN
RUN test -n "$NEXT_PUBLIC_API_URL" && pnpm turbo run build --filter=storefront

FROM node:24-bookworm-slim AS runner
ENV HOSTNAME=0.0.0.0 \
    NODE_ENV=production \
    PORT=8080
WORKDIR /app

COPY --from=builder --chown=node:node /workspace/apps/storefront/.next/standalone ./
COPY --from=builder --chown=node:node /workspace/apps/storefront/.next/static ./apps/storefront/.next/static

USER node
EXPOSE 8080
CMD ["node", "apps/storefront/server.js"]
