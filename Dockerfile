# Multi-stage production build for CloudDump (Unified Fullstack Go + Next.js)

# Stage 1: Build Backend (Go)
FROM golang:1.27-alpine AS backend-builder
WORKDIR /build/backend
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /clouddump-backend ./cmd/server

# Stage 2: Build Frontend (Next.js Standalone)
FROM node:22-alpine AS frontend-builder
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
ENV NODE_ENV=production
ENV BACKEND_PORT=8081
ENV NEXT_PUBLIC_API_URL="/api"
RUN npm run build

# Stage 3: Production Runtime
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME="0.0.0.0"
ENV PORT=3000
ENV BACKEND_PORT=8080
ENV STORAGE_ROOT=/app/storage
ENV STORAGE_LOCAL_ROOT=/app/storage

RUN apk --no-cache add ca-certificates tzdata wget bash

RUN addgroup -g 10001 -S appgroup && \
    adduser -u 10001 -S appuser -G appgroup

RUN mkdir -p /app/storage /app/public /app/.next/static && chown -R appuser:appgroup /app

COPY --from=backend-builder --chown=appuser:appgroup /clouddump-backend /app/clouddump-backend
COPY --from=frontend-builder --chown=appuser:appgroup /build/frontend/public /app/public
COPY --from=frontend-builder --chown=appuser:appgroup /build/frontend/.next/standalone /app/
COPY --from=frontend-builder --chown=appuser:appgroup /build/frontend/.next/static /app/.next/static

COPY --chown=appuser:appgroup start.sh /app/start.sh
RUN chmod +x /app/start.sh

USER appuser

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:${PORT:-3000}/health || exit 1

ENTRYPOINT ["/app/start.sh"]
