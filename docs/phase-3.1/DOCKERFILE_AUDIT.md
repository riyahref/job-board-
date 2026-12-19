# Dockerfile & Compose Audit — Phase 3.1

**Date:** 2026-12-19

## Findings (VERIFIED)
1. **Root `.dockerignore`:** Needs to exclude `frontend/`, `ai-service/`, `docs/`, `tests/`, `.env` to keep backend image small and prevent secret leakage.
2. **Backend `Dockerfile`:** Uses `node:20-alpine`, `npm ci --omit=dev`, `USER node`, `HEALTHCHECK` on `/health`.
3. **AI Service `ai-service/Dockerfile`:** Uses `python:3.12-slim`, non-root `appuser`, `HEALTHCHECK` on `/health`. Missing `ai-service/.dockerignore`.
4. **Frontend `frontend/Dockerfile`:** Missing; needs multi-stage `node:20-alpine` -> `nginx:alpine` production static build with `/api` proxy to `http://api:5000`.
5. **`docker-compose.yml`:** Missing `mongo` service, missing `frontend` service, `redis` had public port `6379:6379`, and `depends_on` lacked `condition: service_healthy`.
6. **Backend Readiness (`src/app.js`):** Has `/health` but lacks `/api/health` and `/api/readyz` checking MongoDB + Redis readiness.
