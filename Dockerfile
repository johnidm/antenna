# syntax=docker/dockerfile:1

# ── Stage 1: Install full dependencies for build ──────────────────────────────
FROM node:24-alpine AS deps
WORKDIR /app

RUN corepack enable

COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ── Stage 2: Build ────────────────────────────────────────────────────────────
FROM deps AS builder
WORKDIR /app

COPY . .

# Build the Nitro node-server bundle → .output/ (includes data/stations.sqlite)
RUN pnpm build

# ── Stage 3: Slim production runner ───────────────────────────────────────────
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# Create a non-root user to run the application
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 --ingroup nodejs antenna

# Copy only the Nitro server output (including embedded stations.sqlite) and package metadata
COPY --from=builder /app/.output   ./.output
COPY                package.json   ./

RUN chown -R antenna:nodejs /app

USER antenna

EXPOSE 3000

# Health check: the Nitro server must respond on /
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD wget -qO- http://localhost:3000/ || exit 1

CMD ["node", ".output/server/index.mjs"]
