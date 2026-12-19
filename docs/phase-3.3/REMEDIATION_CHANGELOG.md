# Remediation Changelog — Phase 3.3

**Date:** 2026-12-19

1. Removed unused `multer-storage-cloudinary` and ran non-breaking `npm audit fix` (eliminated all 3 critical and 5 high backend production npm advisories).
2. Upgraded `Dockerfile` base image: `node:20-alpine` → `node:22-alpine` (`HEALTHCHECK` on `127.0.0.1`).
3. Upgraded `ai-service/Dockerfile` base image: `python:3.12-slim` → `python:3.12-alpine` (with `apk del gcc musl-dev`).
4. Upgraded `frontend/Dockerfile` base images: `node:22-alpine` builder + `nginx:1-alpine-slim` runtime.
5. Hardened `frontend/nginx.conf` (`server_tokens off`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control: no-store` on `/api/`).
6. Added `security_opt: ["no-new-privileges:true"]` to `api`, `ai-service`, and `frontend` in `docker-compose.yml`.
7. Added `npm audit --omit=dev --audit-level=critical` to `.github/workflows/deploy.yml`.
