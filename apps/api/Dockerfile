# syntax=docker/dockerfile:1.7
FROM node:24-bookworm-slim AS base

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

FROM base AS dependencies
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm config set store-dir /pnpm/store && pnpm install --frozen-lockfile

FROM dependencies AS builder
COPY . .
RUN pnpm turbo run build --filter=api

FROM base AS production-dependencies
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm config set store-dir /pnpm/store && pnpm install --prod --frozen-lockfile

FROM node:24-bookworm-slim AS runner
ENV NODE_ENV=production \
    PORT=8080
WORKDIR /app

COPY --from=production-dependencies --chown=node:node /workspace/node_modules ./node_modules
COPY --from=production-dependencies --chown=node:node /workspace/apps/api/package.json ./apps/api/package.json
COPY --from=production-dependencies --chown=node:node /workspace/apps/api/node_modules ./apps/api/node_modules
COPY --from=production-dependencies --chown=node:node /workspace/packages ./packages
COPY --from=builder --chown=node:node /workspace/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=node:node /workspace/packages/analytics/dist ./packages/analytics/dist
COPY --from=builder --chown=node:node /workspace/packages/config/dist ./packages/config/dist
COPY --from=builder --chown=node:node /workspace/packages/contracts/dist ./packages/contracts/dist
COPY --from=builder --chown=node:node /workspace/packages/reporting/dist ./packages/reporting/dist

USER node
EXPOSE 8080
CMD ["node", "apps/api/dist/src/server.js"]
