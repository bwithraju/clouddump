#!/bin/sh
set -e

# Public-facing port (set by Antideploy, defaults to 8080)
export PORT="${PORT:-8080}"
export HOSTNAME="0.0.0.0"
export ENVIRONMENT="${ENVIRONMENT:-production}"
export FRONTEND_URL="${FRONTEND_URL:-https://clouddump.antideploy.app}"
export ALLOWED_ORIGINS="${ALLOWED_ORIGINS:-https://clouddump.antideploy.app,http://localhost:3000}"
export LOG_FORMAT="${LOG_FORMAT:-json}"
export BACKEND_PORT="8081"

echo "[CloudDump] Starting internal Go backend on port ${BACKEND_PORT}..."
PORT="${BACKEND_PORT}" /app/clouddump-backend &

echo "[CloudDump] Waiting for Go backend to be ready on port ${BACKEND_PORT}..."
for i in $(seq 1 30); do
    if wget -q -O - "http://127.0.0.1:${BACKEND_PORT}/health" >/dev/null 2>&1; then
        echo "[CloudDump] Go backend is ready."
        break
    fi
    sleep 0.5
done

echo "[CloudDump] Starting Next.js frontend on ${HOSTNAME}:${PORT}..."
exec node server.js
