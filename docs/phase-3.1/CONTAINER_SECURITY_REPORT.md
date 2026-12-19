# Container Security Report — Phase 3.1

**Date:** 2026-12-19  
**Status:** **VERIFIED**

- `docker exec hirelens-api id -u` -> `1000` (non-root `node`).
- `docker exec hirelens-ai-service id -u` -> `1000` (non-root `appuser`).
- `mongo`, `redis`, and `ai-service` have no host port mappings (internal Docker network only).
- `.dockerignore` files exclude `.env`, `node_modules`, `tests/`, and `docs/`.
- Note: Docker vulnerability scanner (`docker scout` / `trivy`) was not executed.
