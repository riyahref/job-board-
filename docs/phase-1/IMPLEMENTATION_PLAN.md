# Phase 1 Implementation Plan — Critical Backend Remediation & Production Security Hardening

**Date:** 2026-12-18  
**Baseline:** `docs/phase-0/`

---

## 1. Dependency Map & Execution Order

1. **Batch A (P0 Correctness & Auth):** `applicationController.js` (duplicate `applyToJob`, `getApplication` ownership), `authController.js` + `auth.js` + `jwt.js` (`logout` double response, Redis JWT revocation).
2. **Batch B (Resume Upload Security):** `upload.js` + `applicationController.js` + `applicationRoutes.js` (PDF magic-byte validation, unpredictable IDs, private/authenticated Cloudinary access + authenticated download endpoint, cleanup on failure).
3. **Batch C (Company Deletion & Data Integrity):** `Company.js` + `Job.js` + `Application.js` + `companyController.js` + `jobController.js` (soft-delete/archival with `isDeleted`/`deletedAt` and cascading status updates, idempotent deletion).
4. **Batch D (P1 Security & Reliability):** `companyController.js` (remove `user.email`), `companyRoutes.js`/`companyValidator.js` (`PATCH /:id/verify`), `cache.js` (`SCAN` instead of `KEYS`) + `jobController.js` (invalidate cache on mutations), `jobController.js` (escape `city` regex), `email.js` (HTML-escape template variables), `redis.js` (`rejectUnauthorized: true`), `rateLimiter.js` + `app.js` (Redis store + `trust proxy`), `server.js` + `cronJobs.js` (graceful shutdown).
5. **Batch E (P2 Improvements):** Explicit field picking (no `...req.body`), pagination on 5 endpoints, `.env.example` completion, application status transition state machine + `job` null-check, `Dockerfile` hardening, `.github/workflows/deploy.yml` improvements.
6. **Batch F (Testing & Linting):** `eslint.config.js`, `jest` + `supertest` unit & integration tests.

---

## 2. Finding-by-Finding Plan

| Finding ID | Original Issue | Root Cause | Affected Files | Proposed Fix | Security / Regression Risk | Required Tests | Acceptance Criteria |
|---|---|---|---|---|---|---|---|
| AUD-01 | Duplicate `applyToJob` | Second `exports.applyToJob` overwrites first; first has double `sendSuccess` | `src/controllers/applicationController.js`, `src/routes/applicationRoutes.js` | Remove first definition; keep single `applyToJob` with `req.file` check and Joi validation | Low; preserves intended multipart upload flow | Duplicate application test, concurrent apply test | Single `applyToJob` handler; 409 on duplicate |
| AUD-02 | Broken `getApplication` ownership | `application.company` populated, compared to `req.user.userId` | `src/controllers/applicationController.js` | Populate `company` with `user` and compare `application.company.user.toString() === req.user.userId` | High security fix; prevents unauthorized access | Candidate, company owner, other company, admin access tests | Owner & candidate allowed; others 403 |
| AUD-07 | `logout` double response & no JWT revocation | `sendSuccess` + `res.json` both called; stateless JWT | `src/controllers/authController.js`, `src/middleware/auth.js`, `src/utils/jwt.js`, `src/routes/authRoutes.js` | Single response; add `jti` to JWT; store revoked `jti` in Redis with TTL; check in `protect` | Handle Redis unavailability safely (fail-open with warning or configurable) | Logout test, revoked token rejected test, Redis down test | Single 200 response; revoked token returns 401 |
| AUD-16 | Spoofable & public resume uploads | Only checks `file.mimetype`; Cloudinary `raw` public URL | `src/middleware/upload.js`, `src/controllers/applicationController.js`, `src/routes/applicationRoutes.js` | Memory/buffer upload + PDF `%PDF-` magic-byte check + `crypto.randomUUID()` public_id + Cloudinary `type: 'authenticated'` + authenticated `/applications/:id/resume` endpoint | Prevents MIME spoofing & unauthorized resume access | Invalid file magic bytes rejected (400); unauthorized resume access (403) | Only valid PDFs accepted; private storage + authorized retrieval |
| AUD-18 | Orphaned records on company deletion | `findByIdAndDelete` without cascading | `src/models/Company.js`, `src/models/Job.js`, `src/controllers/companyController.js` | Soft-delete (`isDeleted: true, deletedAt`) on Company & its Jobs (`status: 'closed'`), idempotent | Preserves historical applications | Delete company test, idempotency test | Company & jobs soft-deleted; historical applications preserved |
| AUD-03 | Public `user.email` exposure | `populate('user', 'name email')` on public routes | `src/controllers/companyController.js` | Change to `populate('user', 'name')` | Low | Public company GET test | `email` absent from public responses |
| AUD-04 | Non-atomic `totalApplications` | Separate `Application.create` and `Job.findByIdAndUpdate` | `src/controllers/applicationController.js` | Use atomic `$inc` with error rollback if counter update fails | Low | Apply & withdraw counter tests | Counter stays consistent |
| AUD-05 | Unreachable `isVerified` | Stripped by Joi `stripUnknown: true` | `src/routes/companyRoutes.js`, `src/controllers/companyController.js` | Add `PATCH /api/v1/companies/:id/verify` (`authorize('admin')`) | Low | Admin verify vs non-admin 403 test | Admin can verify; non-admin gets 403 |
| AUD-08 | Stale cache & blocking `redis.keys()` | Mutations don't invalidate; `KEYS` blocks Redis | `src/middleware/cache.js`, `src/controllers/jobController.js` | Replace `KEYS` with `SCAN` stream; invalidate on job create/update/delete | Low | Cache invalidation unit test | `SCAN` used; mutations invalidate cache |
| AUD-09 | ReDoS in `city` filter | Unescaped `new RegExp(city, 'i')` | `src/controllers/jobController.js` | Escape regex metacharacters | Low | Regex special chars test | Special chars escaped safely |
| AUD-11 | Email HTML injection | Raw interpolation in `email.js` | `src/utils/email.js` | Add `escapeHtml()` helper for all template variables | Low | HTML escaping unit test | `<script>` etc. escaped |
| AUD-14 | Redis TLS `rejectUnauthorized: false` | Hardcoded `false` | `src/config/redis.js` | Default `rejectUnauthorized: true` | Low | Config unit test | TLS verification enabled by default |
| AUD-15 | In-memory rate limit & missing `trust proxy` | Default memory store; no `trust proxy` | `src/middleware/rateLimiter.js`, `src/app.js` | Use `rate-limit-redis` when Redis available; `app.set('trust proxy', 1)` | Low | Rate limiter & proxy test | Distributed store + `trust proxy` set |
| AUD-13 | Incomplete graceful shutdown | `SIGTERM` only closes HTTP server | `server.js`, `src/utils/cronJobs.js` | Close HTTP, stop cron, `mongoose.connection.close()`, `redis.quit()` | Low | Shutdown handler test | Clean resource teardown |
| P2-ALL | `...req.body`, pagination, `.env.example`, status transitions, Dockerfile, CI | Various P2 gaps | `companyController.js`, `jobController.js`, `applicationController.js`, `.env.example`, `Dockerfile`, `.github/workflows/deploy.yml` | Explicit field picking, pagination on 5 endpoints, complete `.env.example`, status state machine + `job` null check, non-root `Dockerfile`, CI lint+test | Low | Pagination, status transition, lint, Jest/Supertest suite | All tests & lint pass |
