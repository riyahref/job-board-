# Frontend Security Report — Phase 3.3

**Date:** 2026-12-19

- **Nginx Hardening (`frontend/nginx.conf`):**
  - `server_tokens off;`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Cache-Control: no-store` on `/api/` proxy responses
- **Base Image:** `node:22-alpine` builder + `nginx:1-alpine-slim` runtime (`18C/69H` → `1C/3H`).
- **Deferred Application Finding:** `react-router` / `react-router-dom` v6 advisory (fix requires breaking upgrade to v7).
