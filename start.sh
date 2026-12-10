#!/bin/sh
set -e

# Public-facing port (set by Antideploy, defaults to 8080)
export PORT="${PORT:-8080}"
export HOSTNAME="0.0.0.0"
export ENVIRONMENT="${ENVIRONMENT:-production}"
# Public domain: force clouddump.cv so Google OAuth redirect and post-login
# redirects use the owned domain (Antideploy env values were not reaching the
# backend, leaving the old antideploy.app redirect in the consent screen).
export GOOGLE_REDIRECT_URI="https://clouddump.cv/api/oauth/google/callback"
export GOOGLE_REDIRECT_URL="https://clouddump.cv/api/oauth/google/callback"
export FRONTEND_URL="https://clouddump.cv"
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
