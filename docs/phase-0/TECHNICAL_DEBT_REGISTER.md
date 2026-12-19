# Technical Debt Register — HireLens (`job-board-api`)

**Date:** 2026-12-18

| ID | Description | Impact | Severity | Effort | Recommended Phase | Acceptance Criteria |
|---|---|---|---|---|---|---|
| TD-01 | Remove duplicate `applyToJob` in `applicationController.js` | Dead code & double response bug | **P0** | S | Phase 1 | Single `applyToJob` handler with Joi validation |
| TD-02 | Fix `getApplication` company ownership check | Broken authorization for recruiters | **P0** | S | Phase 1 | Company owner can view own job applications; others get 403 |
| TD-03 | Fix `logout` double response & add Redis JWT blacklist | `ERR_HTTP_HEADERS_SENT` + unrevoked tokens | **P0** | M | Phase 1 | Single 200 response; revoked JWT rejected by `protect` |
| TD-04 | Secure resume uploads (magic bytes + private storage) | Spoofable uploads + public resume URLs | **P0** | M | Phase 1 | Magic-byte PDF check; signed/private URLs |
| TD-05 | Cascade/block company & job deletion | Orphaned jobs and applications | **P0** | M | Phase 1 | Soft-delete/archive or cascade cleanup |
| TD-06 | Remove `user.email` from public company responses | PII leakage | **P1** | S | Phase 1 | `email` excluded from public `Company` endpoints |
| TD-07 | Invalidate Redis cache on job mutations & use `SCAN` | Stale job listings; blocking `KEYS` | **P1** | S | Phase 1 | Cache invalidated on create/update/delete |
| TD-08 | Add ESLint flat config (`eslint.config.js`) | `npm run lint` fails | **P1** | S | Phase 1 | `npm run lint` exits 0 |
| TD-09 | Add Jest/Supertest test suite | Zero automated test coverage | **P1** | L | Phase 1 | Unit + integration tests passing in CI |
| TD-10 | Graceful shutdown for MongoDB & Redis | Connection leaks on `SIGTERM` | **P1** | S | Phase 1 | `mongoose.connection.close()` and `redis.quit()` on exit |
