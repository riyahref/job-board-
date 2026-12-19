# Application Security Report — Phase 3.2

**Date:** 2026-12-19  
**Status:** **VERIFIED**

- Verified against live Docker stack (`isolation-and-ai.spec.ts`):
  - Mass assignment of `role: 'admin'` via `PATCH /api/v1/candidates/profile` ignored (`role` stayed `'candidate'`).
  - Spoofed PDF magic bytes (`NOT_A_PDF` with `application/pdf`) rejected with `400`.
  - `POST /api/v1/auth/logout` revoked JWT in Redis; reuse on `GET /api/v1/auth/me` returned `401`.
  - Recruiter self-verification rejected with `403`.
