# -------------------------------------------------------------
# STAGE 1: Build React TypeScript Frontend
# -------------------------------------------------------------
FROM node:22-alpine AS frontend-builder
WORKDIR /app/frontend

RUN corepack enable
COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY frontend/ ./
RUN pnpm build

# -------------------------------------------------------------
# STAGE 2: Build Express TypeScript Backend
# -------------------------------------------------------------
FROM node:22-alpine AS backend-builder
WORKDIR /app/backend

RUN corepack enable
COPY backend/package.json backend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY backend/ ./
RUN pnpm build

# -------------------------------------------------------------
# STAGE 3: Production Runner
# -------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8000

# Install production dependencies for backend
RUN corepack enable
COPY backend/package.json backend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod

# Copy compiled backend dist (data/ is created at runtime)
COPY --from=backend-builder /app/backend/dist ./dist
RUN mkdir -p data

# Copy built frontend dist
COPY --from=frontend-builder /app/frontend/dist /app/frontend/dist

EXPOSE 8000

CMD ["node", "dist/server.js"]
