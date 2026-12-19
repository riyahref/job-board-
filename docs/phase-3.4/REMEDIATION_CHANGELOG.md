# Remediation Changelog — Phase 3.4

**Date:** 2026-12-19

1. **`Dockerfile` (Backend):** Added `apk upgrade --no-cache` and removed unused global `npm`, `npx`, `corepack`, and `yarn` after `npm ci --omit=dev` (eliminated `CVE-2026-137199` / `1C` and `tar@7.5.22` / `22H`, `pacote@20.0.1` / `1H`).
2. **`ai-service/Dockerfile`:** Added `apk upgrade --no-cache` and upgraded `setuptools>=78.1.1`.
3. **`frontend/Dockerfile`:** Added `apk upgrade --no-cache` in `nginx:1-alpine-slim` (eliminated `CVE-2026-4738` / `zlib` `1C`).
4. **`src/utils/email.js`:** Applied `escapeHtml()` to `candidateName`, `jobTitle`, `companyName`, and `newStatus` in `sendStatusUpdateEmail`.
5. **`.github/workflows/deploy.yml`:** Added `permissions: { contents: read }`, upgraded Node.js to `'22'`, and added `docker compose config --quiet`.
