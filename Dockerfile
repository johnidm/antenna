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

# Generate the Prisma typed client into generated/prisma/
RUN node_modules/.bin/prisma generate

# Build the Nitro node-server bundle → .output/
RUN pnpm build

# ── Stage 3: Minimal migration dependencies (prisma CLI + dotenv only) ────────
FROM node:24-alpine AS migrate-deps
WORKDIR /migrate

RUN corepack enable

COPY package.json ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    PRISMA_VER=$(node -p "require('./package.json').devDependencies.prisma") && \
    DOTENV_VER=$(node -p "require('./package.json').devDependencies.dotenv") && \
    pnpm add "prisma@${PRISMA_VER}" "dotenv@${DOTENV_VER}"

# ── Stage 4: Slim production runner ───────────────────────────────────────────
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# Create a non-root user to run the application
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 --ingroup nodejs antenna

# Only copy the minimal migration CLI deps, Nitro server output, and Prisma schema/migrations
COPY --from=migrate-deps /migrate/node_modules       ./node_modules
COPY --from=builder      /app/.output                ./.output
COPY --from=builder      /app/prisma/schema.prisma   ./prisma/schema.prisma
COPY --from=builder      /app/prisma/migrations      ./prisma/migrations
COPY                     package.json                ./
COPY                     prisma.config.ts            ./
COPY                     entrypoint.sh               ./

RUN chmod +x entrypoint.sh && \
    chown -R antenna:nodejs /app

USER antenna

EXPOSE 3000

# Health check: the Nitro server must respond on /
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD wget -qO- http://localhost:3000/ || exit 1

ENTRYPOINT ["./entrypoint.sh"]
