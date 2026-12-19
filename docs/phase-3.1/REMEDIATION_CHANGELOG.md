# Remediation Changelog — Phase 3.1

**Date:** 2026-12-19

- Added `frontend/Dockerfile`, `frontend/nginx.conf`, `frontend/.dockerignore` (multi-stage Nginx static build + `/api` proxy).
- Added `ai-service/.dockerignore` and updated root `.dockerignore`.
- Added `/api/health` and `/api/readyz` (MongoDB + Redis readiness check) to `src/app.js`.
- Updated `docker-compose.yml` to include `mongo`, `redis` (internal-only + AOF + healthcheck), `ai-service` (internal-only + healthcheck), `api` (`depends_on: service_healthy`), and `frontend`.
