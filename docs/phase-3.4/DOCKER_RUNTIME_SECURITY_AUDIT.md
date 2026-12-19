# Docker Runtime Security Audit — Phase 3.4

**Date:** 2026-12-19

- **Non-Root Execution:** `hirelens-api` UID `1000` (`node`), `hirelens-ai-service` UID `1000` (`appuser`).
- **Runtime Privileges:** `no-new-privileges:true` verified on `hirelens-api`, `hirelens-ai-service`, and `hirelens-frontend`.
- **Attack Surface Reduction:** Global `npm`, `npx`, `corepack`, and `yarn` removed from `hirelens-api` runtime image (`384 → 202` indexed packages). `gcc` and `musl-dev` purged from `hirelens-ai-service` after build.
- **Network Isolation:** `mongo`, `redis`, and `ai-service` have no host port mappings.
- **Nginx Hardening:** `server_tokens off`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cache-Control: no-store` on `/api/`.
