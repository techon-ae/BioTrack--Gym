# Multi-stage Dockerfile for NestJS API Server
FROM node:20-alpine AS builder

WORKDIR /app

# Enable pnpm via corepack
RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy monorepo configuration and package definitions
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY packages/config ./packages/config
COPY packages/shared/package.json ./packages/shared/
COPY packages/db/package.json ./packages/db/
COPY packages/ui/package.json ./packages/ui/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY packages/punch-core/package.json ./packages/punch-core/
COPY apps/worker/package.json ./apps/worker/

# Install dependencies with lockfile
RUN pnpm install --frozen-lockfile

# Copy source code for backend and internal packages
COPY packages/shared ./packages/shared
COPY packages/db ./packages/db
COPY packages/punch-core ./packages/punch-core
COPY apps/api ./apps/api

# Build shared library, database client and NestJS API
RUN pnpm --filter @biometric/shared build
RUN pnpm --filter @biometric/db build
RUN pnpm --filter @biometric/punch-core build
RUN pnpm --filter @biometric/api build

# Production Runner Stage
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy monorepo configuration
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY packages/config ./packages/config

# Copy entire node_modules from builder
COPY --from=builder /app/node_modules ./node_modules

# Copy full built packages so both NestJS and db-init (drizzle-kit push & seed) have schema & configs
COPY --from=builder /app/packages/shared ./packages/shared
COPY --from=builder /app/packages/db ./packages/db
COPY --from=builder /app/packages/punch-core ./packages/punch-core
COPY --from=builder /app/apps/api ./apps/api

# Expose HTTP API (4000) and Biometric Terminal hardware socket (4370 TCP/UDP)
EXPOSE 4000
EXPOSE 4370/tcp
EXPOSE 4370/udp

# Container healthcheck
HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:4000/api/health || exit 1

CMD ["node", "apps/api/dist/main.js"]
