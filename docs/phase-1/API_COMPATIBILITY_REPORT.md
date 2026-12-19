# API Compatibility Report — Phase 1

**Date:** 2026-12-18

- **Preserved Endpoints:** All existing `/api/v1/auth/*`, `/api/v1/companies/*`, `/api/v1/jobs/*`, `/api/v1/applications/*`, and `/health` routes remain backward compatible.
- **New Endpoints:**
  - `GET /api/v1/applications/:id/resume` (authenticated, authorized signed resume URL)
  - `PATCH /api/v1/companies/:id/verify` (admin-only company verification)
- **Behavioral Fixes:**
  - `POST /api/v1/auth/logout` now returns a single `200` JSON response instead of crashing with `ERR_HTTP_HEADERS_SENT`.
  - `GET /api/v1/companies` no longer returns `user.email` and supports `page`/`limit` pagination.
  - `PATCH /api/v1/applications/:id/status` enforces valid state transitions (`pending` → `reviewed`/`accepted`/`rejected`, `reviewed` → `accepted`/`rejected`).
