# API Regression Report — Phase 1

**Date:** 2026-12-19

- **Static Route & Middleware Inspection:** **VERIFIED** — All existing `/api/v1/auth/*`, `/api/v1/companies/*`, `/api/v1/jobs/*`, `/api/v1/applications/*`, and `/health` routes remain registered.
- **New Endpoints:** `GET /api/v1/applications/:id/resume` and `PATCH /api/v1/companies/:id/verify`.
- **Runtime Regression Execution:** **NOT VERIFIED** — `npm test` could not run because `jest` and `supertest` are not installed (`ENOSPC`).
