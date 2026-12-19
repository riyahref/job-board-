# Security Assessment — HireLens (`job-board-api`)

**Date:** 2026-12-18  
**Method:** Static source-level security review (all findings **VERIFIED** in source).

---

| ID | Category | Severity | Affected Component | Scenario & Evidence | Recommended Fix | Pre-Prod Blocker? |
|---|---|---|---|---|---|---|
| SEC-01 | Authorization | **P0** | `applicationController.js:168-174` | `getApplication` compares `application.company.toString()` (populated object) to `req.user.userId`, breaking company access. | Resolve `Company.findById` and compare `company.user.toString()`. | Yes |
| SEC-02 | File Upload & Privacy | **P0** | `upload.js:6-21` | Only checks `file.mimetype === 'application/pdf'` (spoofable) and stores resumes in Cloudinary `raw` without private/signed URLs. | Validate PDF magic bytes; use private object storage with signed URLs. | Yes |
| SEC-03 | Session / JWT | **P0** | `authController.js:66-76` | `logout` sends double response (`ERR_HTTP_HEADERS_SENT`) and has no server-side JWT revocation. | Fix double response; implement Redis JTI/token blacklist. | Yes |
| SEC-04 | Data Exposure | **P1** | `companyController.js:25, 37` | Public `getAllCompanies` and `getCompany` populate `user.email`. | Remove `email` from public `populate` projections. | Yes |
| SEC-05 | Injection (ReDoS) | **P1** | `jobController.js:44` | `new RegExp(city, 'i')` uses unescaped user input. | Escape regex metacharacters before constructing `RegExp`. | Yes |
| SEC-06 | Email HTML Injection | **P1** | `email.js:33-136` | `candidateName`, `jobTitle`, `companyName` interpolated raw into HTML. | HTML-escape all template variables. | Yes |
| SEC-07 | TLS Verification | **P1** | `redis.js:5` | `tls: { rejectUnauthorized: false }` disables cert verification. | Enable `rejectUnauthorized: true`. | Yes |
| SEC-08 | Rate Limiting | **P1** | `rateLimiter.js`, `app.js` | In-memory store (not distributed) and missing `trust proxy`. | Use Redis rate-limit store and `app.set('trust proxy', 1)`. | Yes |
| SEC-09 | CORS | **P2** | `app.js:14` | Falls back to `origin: '*'` if `CLIENT_URL` is unset. | Fail closed or restrict origins in production. | No |
| SEC-10 | Container Privileges | **P2** | `Dockerfile` | Container runs as `root`. | Switch to non-root `USER node`. | No |
