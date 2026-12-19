# Audit Validation Report — HireLens (`job-board-api`)

**Date:** 2026-12-18  
**Note:** `docs/PRODUCTION_READINESS_AUDIT.md` does not exist in the repository. Therefore, validation was performed directly against the 20 audit items specified in Phase 0 Workstream B and the current source code.

---

## Summary of Findings

- **P0 (Critical):** 5 findings
- **P1 (High):** 9 findings
- **P2 (Medium):** 6 findings
- **Total Validated:** 20 items (all **VERIFIED** by static code inspection)

---

## Detailed Validation

| ID | Issue | File & Lines | Status | Severity | Evidence & Remediation |
|---|---|---|---|---|---|
| AUD-01 | Duplicate `applyToJob` controller definition | `src/controllers/applicationController.js:14-76, 252-303` | VERIFIED | **P0** | `exports.applyToJob` is defined twice; the second overwrites the first. First definition also calls `sendSuccess` twice (lines 73, 75). **Fix:** Remove first definition and consolidate. |
| AUD-02 | Broken `getApplication` company ownership check | `src/controllers/applicationController.js:168-174` | VERIFIED | **P0** | `application.company` is populated (`name logoUrl`), so `application.company.toString()` is `"[object Object]"` and compares `Company._id` to `User._id`. `isCompanyOwner` is always `false`. **Fix:** Populate `company` with `user` or query `Company.findById` and compare `company.user.toString() === req.user.userId`. |
| AUD-03 | Exposure of private user emails on public company endpoints | `src/controllers/companyController.js:25, 37` | VERIFIED | **P1** | `getAllCompanies` and `getCompany` populate `('user', 'name email')`, leaking recruiter/owner email addresses publicly. **Fix:** Remove `email` from public `populate` projections. |
| AUD-04 | Non-atomic application/job counter updates | `src/controllers/applicationController.js:289-299, 242-247` | VERIFIED | **P1** | `Application.create`/`findByIdAndDelete` and `Job.findByIdAndUpdate($inc)` run without a MongoDB transaction. **Fix:** Wrap in a Mongoose session/transaction or reconcile via aggregation. |
| AUD-05 | Company verification (`isVerified`) unreachable | `src/validators/companyValidator.js:44-62`, `src/controllers/companyController.js:74-76` | VERIFIED | **P1** | `validate.js` uses `stripUnknown: true`, and `isVerified` is not in `updateCompanySchema`, so `req.body.isVerified` is stripped before `updateCompany` runs. **Fix:** Add a dedicated `PATCH /companies/:id/verify` admin-only endpoint. |
| AUD-06 | Unsafe request-body spreading | `src/controllers/companyController.js:14-17`, `src/controllers/jobController.js:17-21` | VERIFIED | **P2** | `...req.body` is passed directly to `Model.create()`. Mitigated partially by `stripUnknown: true` in Joi, but explicit field picking is safer. **Fix:** Whitelist fields explicitly. |
| AUD-07 | `logout` sends double HTTP response & no JWT revocation | `src/controllers/authController.js:66-76` | VERIFIED | **P0** | Calls `sendSuccess(res, null, 200)` AND `res.status(200).json(...)`, causing `ERR_HTTP_HEADERS_SENT`. Also JWT is stateless with no Redis blacklist. **Fix:** Remove duplicate response; implement Redis token/JTI blacklist. |
| AUD-08 | Redis cache never invalidated on job mutations & uses `redis.keys()` | `src/middleware/cache.js:38-52`, `src/controllers/jobController.js` | VERIFIED | **P1** | `invalidateCache` is only called in `cronJobs.js`, never in `createJob`, `updateJob`, or `deleteJob`. Also `redis.keys()` blocks Redis in production. **Fix:** Invalidate on job mutations and replace `KEYS` with `SCAN`. |
| AUD-09 | MongoDB query sanitization & regex injection | `src/app.js:24-40`, `src/controllers/jobController.js:44` | VERIFIED | **P1** | Custom sanitizer strips `$`/`.` keys, but `city` in `getAllJobs` is passed raw into `new RegExp(city, 'i')` (ReDoS risk). **Fix:** Escape regex special characters. |
| AUD-10 | Unbounded API queries (missing pagination) | `src/controllers/companyController.js:24`, `jobController.js:90, 101`, `applicationController.js:80, 112` | VERIFIED | **P2** | `getAllCompanies`, `getCompanyJobs`, `getMyJobs`, `getMyApplications`, `getJobApplications` have no `.limit()` or pagination. **Fix:** Add standard `page`/`limit` pagination. |
| AUD-11 | Email HTML injection | `src/utils/email.js:33-136` | VERIFIED | **P1** | `candidateName`, `jobTitle`, `companyName` are interpolated directly into HTML templates without escaping. **Fix:** HTML-escape all dynamic template variables. |
| AUD-12 | Missing environment variables in `.env.example` | `.env.example:1-25` | VERIFIED | **P2** | `.env.example` omits `REDIS_URL`, `REDIS_PASSWORD`, `EMAIL_FROM`, `CLIENT_URL` used in `src/config/redis.js`, `src/utils/email.js`, `src/app.js`. **Fix:** Document all required/optional env vars and validate at startup. |
| AUD-13 | Database & Redis lifecycle management | `server.js:33-42`, `src/config/db.js` | VERIFIED | **P1** | `SIGTERM` handler closes HTTP server but does not close Mongoose or Redis connections. **Fix:** Close `mongoose.connection` and `redis.quit()` on `SIGTERM`/`SIGINT`. |
| AUD-14 | TLS certificate verification disabled | `src/config/redis.js:5` | VERIFIED | **P1** | `tls: { rejectUnauthorized: false }` disables TLS cert verification for `REDIS_URL`. **Fix:** Enforce `rejectUnauthorized: true` (configurable via env if needed). |
| AUD-15 | In-memory rate limiting & missing `trust proxy` | `src/middleware/rateLimiter.js:1-24`, `src/app.js` | VERIFIED | **P1** | `express-rate-limit` uses default in-memory store (not shared across instances) and `app.set('trust proxy', 1)` is missing behind reverse proxies. **Fix:** Use Redis store and configure `trust proxy`. |
| AUD-16 | Resume upload validation & privacy | `src/middleware/upload.js:6-21` | VERIFIED | **P0** | Only checks `file.mimetype === 'application/pdf'` (spoofable) and uploads to Cloudinary `raw` without private/authenticated access control. **Fix:** Validate PDF magic bytes and use private/signed URLs. |
| AUD-17 | Application status transitions unconstrained | `src/controllers/applicationController.js:199` | VERIFIED | **P2** | Any status can transition to any other status (e.g. `rejected` → `accepted`). Also `job` null-check missing on line 190 (`job.postedBy` throws 500 if job deleted). **Fix:** Enforce state machine + null check. |
| AUD-18 | Company deletion leaves orphaned jobs/applications | `src/controllers/companyController.js:106` | VERIFIED | **P0** | `Company.findByIdAndDelete` does not delete or archive related `Job` and `Application` records. **Fix:** Cascade soft-delete/archive or block deletion with active jobs. |
| AUD-19 | Docker security & reproducibility | `Dockerfile:1-15` | VERIFIED | **P2** | Uses `npm install --production` (ignores lockfile) instead of `npm ci --omit=dev`, runs as `root`, and has no `HEALTHCHECK`. **Fix:** Use `npm ci --omit=dev`, non-root `USER node`, add `HEALTHCHECK`. |
| AUD-20 | CI/CD coverage & test reliability | `.github/workflows/deploy.yml` | VERIFIED | **P2** | CI only runs `node --check server.js` and `require('./src/app')`; no linter, no unit/integration tests, and `deploy` runs `railway up` without staging or health verification. **Fix:** Add lint, tests, and staging gate. |
