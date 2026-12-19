# Security & Privacy — Phase 2

**Date:** 2026-12-19

- All Phase 1 & 1.1 security controls preserved: JWT `jti` Redis fail-closed revocation, `%PDF-` magic-byte validation, private Cloudinary `authenticated` storage, company soft-delete, email HTML escaping, Redis `SCAN`, and `RedisRateLimitStore`.
- **Object-Level Authorization:** Candidates cannot access `/api/v1/admin/*` (403) or `/api/v1/applications/:id/notes` (403); `notes` and `companyNotes` are excluded from candidate `GET /applications/:id` queries.
- **Mass Assignment Protection:** `PATCH /api/v1/candidates/profile` explicitly allowlists profile fields and ignores `role` and `isActive`.
- **Notification Isolation:** `GET /api/v1/notifications` filters strictly by `user: req.user.userId`.
