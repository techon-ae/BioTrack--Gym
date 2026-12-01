# Multi-stage Dockerfile for React Vite SPA + Nginx Reverse Proxy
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

# Copy source code for frontend and UI components
COPY packages/shared ./packages/shared
COPY packages/ui ./packages/ui
COPY apps/web ./apps/web

# Set VITE_API_URL to relative /api for Nginx reverse proxy
ENV VITE_API_URL=/api
# Google Maps for the web app (empty = Esri). The key ends up in the page: restrict it to your web address.
ARG VITE_GOOGLE_MAPS_KEY=
ENV VITE_GOOGLE_MAPS_KEY=$VITE_GOOGLE_MAPS_KEY

# Build shared library, UI package, and React production bundle
RUN pnpm --filter @biometric/shared build
RUN pnpm --filter @biometric/ui build
RUN pnpm --filter @biometric/web build

# Production Runner Stage: High-performance Nginx Alpine
FROM nginx:alpine AS runner

# Remove default welcome files
RUN rm -rf /usr/share/nginx/html/*

# Copy compiled React production dist
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

# Copy production Nginx reverse proxy configuration
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf

# Expose HTTP port 80
EXPOSE 80

# Healthcheck
HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:80/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
