# Dockerfile & Compose Hardening Report — Phase 3.3

**Date:** 2026-12-19

- **Non-Root Execution Verified:** `hirelens-api` UID `1000` (`node`), `hirelens-ai-service` UID `1000` (`appuser`).
- **No New Privileges Verified:** `no-new-privileges:true` active on `hirelens-api`, `hirelens-ai-service`, and `hirelens-frontend`.
- **Health Checks:** Switched health check URLs to `127.0.0.1` across all Dockerfiles.
- **Network Isolation:** `mongo`, `redis`, and `ai-service` have no host port mappings.
- **Build Surface:** `ai-service` purges `gcc` and `musl-dev` after wheel compilation; `frontend` uses `nginx:1-alpine-slim`.
