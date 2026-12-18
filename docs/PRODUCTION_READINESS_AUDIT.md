# Job Board API — Production Readiness Audit

**Repository:** [riyahref/job-board-](https://github.com/riyahref/job-board-)  
**Branch reviewed:** `main`  
**Review date:** 18 December 2026  
**Review type:** Static repository/code/configuration audit  
**Scope:** Repository tree, README, Node/Express entry point, routes, controllers, middleware, models, validators, integrations, Docker, and GitHub Actions workflow.

> **Important scope note:** This review was performed against the contents visible on the GitHub `main` branch. The API was not run locally, no external service credentials were available, and no browser-based UI or frontend project is present in this repository tree. Findings below are classified as confirmed from source, likely risks requiring runtime verification, or recommended engineering improvements. This is not a penetration test or production certification.

---

## 1. Executive assessment

**Current assessment: Not production-ready. Significant correctness, authorization, data-consistency, documentation, and delivery-pipeline gaps need to be addressed before treating this as a production-grade service.**

The project has a useful starting separation of concerns: routes, controllers, middleware, models, validators, configuration, and utility modules are present. It also includes practical integrations such as MongoDB, Redis, Cloudinary, email, Docker, and a Railway deployment workflow.

However, the implementation does not consistently deliver the guarantees implied by the README. The most important concerns are:

1. The application controller contains duplicate `applyToJob` definitions. The later implementation overrides the earlier one, so the effective route handler is the file-upload version and it expects a multipart PDF upload.
2. Application creation and the job's application counter are separate writes. A failure between them can leave the counter incorrect. Withdraw has the same multi-write consistency issue.
3. Job and company update paths accept request bodies too directly. This creates mass-assignment and sensitive-field integrity risks unless validators strictly whitelist every permitted field.
4. Public company endpoints populate and return the related user's email. This is unnecessary exposure of personal data.
5. The cache implementation uses Redis `KEYS` for invalidation and caches public responses by URL. Key construction, invalidation coverage, cache failures, and cache correctness need redesign and tests.
6. The current CI workflow is not a meaningful test pipeline. It runs a syntax check on the entry point and attempts to require the app, then deploys.
7. The Docker build uses `npm install --production`, is not hardened as a non-root image, and the Compose dependency does not wait for Redis health.
8. The README claims multiple production features and configuration details that do not match the code or actual repository layout.

**Recommendation:** Stabilize correctness and authorization first. Then establish repeatable tests and a reliable delivery pipeline. Only after those gates pass should the team spend time on larger refactoring or UI work.

---

## 2. Repository inventory and structure

The reviewed repository is a **backend API**, not a full-stack job-board product.

### Current tracked structure (from the recursive Git tree)

```text
job-board-/
├── .github/
│   └── workflows/
│       └── deploy.yml
├── .dockerignore
├── .env.example
├── .gitignore
├── Dockerfile
├── README.md
├── docker-compose.yml
├── package.json
├── package-lock.json
├── server.js
└── src/
    ├── app.js
    ├── config/
    │   ├── cloudinary.js
    │   ├── db.js
    │   └── redis.js
    ├── controllers/
    │   ├── applicationController.js
    │   ├── authController.js
    │   ├── companyController.js
    │   └── jobController.js
    ├── middleware/
    │   ├── auth.js
    │   ├── authorize.js
    │   ├── cache.js
    │   ├── errorHandler.js
    │   ├── rateLimiter.js
    │   ├── upload.js
    │   └── validate.js
    ├── models/
    │   ├── Application.js
    │   ├── Company.js
    │   ├── Job.js
    │   └── User.js
    ├── routes/
    │   ├── applicationRoutes.js
    │   ├── authRoutes.js
    │   ├── companyRoutes.js
    │   └── jobRoutes.js
    ├── utils/
    │   ├── AppError.js
    │   ├── catchAsync.js
    │   ├── cronJobs.js
    │   ├── email.js
    │   ├── jwt.js
    │   ├── logger.js
    │   └── response.js
    └── validators/
        ├── applicationValidator.js
        ├── authValidators.js
        ├── companyValidator.js
        └── jobValidator.js
```

### Structure observations

- The high-level feature grouping is a reasonable start, but it is still a small monolithic API. Do not split it into microservices simply to look enterprise-grade.
- There is no frontend source tree, frontend package, UI asset directory, or browser test setup in this repository. Therefore a UI/visual-design audit cannot be completed from this repo. If the frontend is in a separate repository, audit it separately and connect it to the API contract.
- There is no visible `tests/` or `__tests__/` directory, no test script in `package.json`, and no test configuration.
- There is no visible API contract directory (OpenAPI/Swagger), migration/seed directory, or operational runbook.
- There is no dedicated service/domain layer. Controllers currently own query composition, business rules, persistence, counters, and email calls. That is manageable at this scale but is becoming hard to test and reason about.
- `src/config` modules initialize integrations at import time. Prefer explicit, validated startup configuration and dependency injection for testability.
- `logs/` is described in the README and Dockerfile but is not a tracked source directory. Runtime log files should normally be ephemeral/container stdout or deliberately mounted, not committed.

### Suggested target structure

Do this incrementally; preserve the existing framework and API behavior while moving one feature at a time.

```text
job-board-api/
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── deploy.yml
├── docs/
│   ├── architecture/
│   ├── api/
│   │   └── openapi.yaml
│   ├── decisions/
│   └── operations/
├── scripts/
│   ├── seed/
│   └── maintenance/
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── security/
│   └── fixtures/
├── src/
│   ├── app.js
│   ├── server.js
│   ├── config/
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── auth.routes.js
│   │   │   ├── auth.controller.js
│   │   │   ├── auth.service.js
│   │   │   ├── auth.validation.js
│   │   │   └── auth.repository.js
│   │   ├── companies/
│   │   ├── jobs/
│   │   └── applications/
│   ├── middleware/
│   ├── integrations/
│   │   ├── email/
│   │   ├── cloudinary/
│   │   └── cache/
│   ├── jobs/
│   ├── shared/
│   │   ├── errors/
│   │   ├── logging/
│   │   ├── http/
│   │   └── validation/
│   └── app.js
├── .dockerignore
├── .env.example
├── Dockerfile
├── compose.yaml
├── package.json
├── package-lock.json
└── README.md
```

**Important:** This target is a direction, not a requirement to move every file immediately. A simpler structure with the current folders plus `services/`, `tests/`, and `docs/` is a perfectly good intermediate production structure.

---

## 3. Critical and high-priority findings

### P0 — Resolve before any production claim

#### P0.1 — Duplicate application handler definition

**File:** `src/controllers/applicationController.js`

The module assigns `exports.applyToJob` more than once. The later implementation replaces the earlier one in Node's module export object. The earlier version contains application-confirmation email logic, but because it is overwritten, that logic is never called by the route. The effective handler therefore also contradicts the README's claim that application confirmation emails are sent.

The two versions implement different upload contracts:
- The earlier version reads `req.body.resumeUrl`.
- The later version requires `req.file` and reads `req.file.path`.

The route uses `upload.single('resume')`, so the effective route is the later multipart-upload implementation. This makes the earlier handler dead code and creates ambiguity about the supported API contract.

**Required action**
- Keep exactly one `applyToJob` implementation.
- Restore application-confirmation email delivery in the effective handler or a durable background job.
- Choose one resume contract. For the current route, document multipart form-data with a `resume` PDF field plus optional `coverLetter`.
- Remove stale/duplicate implementation and unused validator imports.
- Add an integration test for successful upload, missing file, invalid file type, oversized file, duplicate application, closed job, and expired deadline.

**Acceptance**
- One exported handler exists.
- API documentation, route middleware, controller behavior, and tests all agree on the same upload contract.

#### P1.2 — Make write-field policy explicit and fix the unreachable company verification path

**Files:** `src/controllers/jobController.js`, `src/controllers/companyController.js`, `src/middleware/validate.js`, `src/validators/companyValidator.js`, `src/validators/jobValidator.js`

The current validation middleware uses Joi with `stripUnknown: true`, and the job/company schemas whitelist the fields accepted by these routes. This means the current validated route path already mitigates straightforward unknown-field mass assignment. However, controllers still spread `req.body` into model creation and pass it directly to `findByIdAndUpdate`, coupling security to the exact validator that happens to be mounted on each route. Keep the controller boundary explicit too.

A concrete bug exists in company verification: `companyController.updateCompany` checks whether `req.body.isVerified` was supplied and allows it for admins, but `updateCompanySchema` does not include `isVerified`. Because validation strips unknown keys, the field is removed before the controller sees it. The advertised admin verification path therefore cannot work through this endpoint.

The job create/update schemas also allow status values. Confirm that the product intentionally lets company owners control all of those transitions, or make publish/close/reopen transitions explicit business operations.

**Required action**
- Construct explicit DTOs/allowlists in controllers or services even where Joi currently strips unknown keys.
- Keep `company` and `postedBy` server-assigned on job creation; keep `user` server-assigned on company creation.
- Decide whether admin verification is supported through this endpoint. If yes, add `isVerified` to a dedicated admin-only schema/route or implement a separate admin operation; do not simply allow the field for all roles.
- Define permitted job status transitions and enforce them independently of generic profile/job edits.
- Add tests for protected fields, company verification by admin/non-admin, and job status transitions.

**Severity rationale:** The existing Joi schemas reduce immediate mass-assignment exposure, so this is treated as a high-priority hardening and functional gap rather than a confirmed arbitrary-field exploit.

#### P0.3 — Admin role assignment requires a secure provisioning path

**File:** `src/controllers/authController.js`, `src/validators/authValidators.js`

The registration validator currently allows only `candidate` and `company`, which correctly blocks self-service admin registration. However, no explicit admin provisioning or role-management workflow is visible in the reviewed route/controller set.

**Required action**
- Keep public registration restricted.
- Provide a documented, controlled bootstrap procedure for the first admin (one-time script or operational command).
- Do not add a public admin registration endpoint.
- Audit role changes and protect them with an admin-only operation if role management is required.

**Acceptance**
- A fresh deployment has a documented secure admin bootstrap path.
- Public users cannot become administrators by request-body manipulation.

#### P0.4 — Company public endpoints expose user email

**File:** `src/controllers/companyController.js`

Public company listing and detail handlers populate the associated user using `name email`. The README describes public company discovery, not public exposure of the owner account's email.

**Risk**
- Unintended personal-data disclosure and scraping/spam exposure.
- The data is not required to render a public company profile in most cases.

**Required action**
- Remove email from public populate projections.
- Return only the minimum public company representation.
- If companies need a public contact address, add a separately consented/verified public contact field with explicit exposure rules.
- Add a response-shape test proving private account data is absent.

#### P0.5 — Application ownership check compares incompatible entity IDs

**File:** `src/controllers/applicationController.js`

In `getApplication`, the code populates `application.company` as a Company document, then checks `application.company.toString() === req.user.userId`. Once populated, this value is not the company owner's User ID. The check is therefore not a valid company ownership test and can deny legitimate company owners or behave unexpectedly.

**Required action**
- Resolve the company owner through the populated `company.user` or query the owning Company by `application.company`.
- Compare the authenticated user ID to the actual owner User ID.
- Keep the admin bypass explicit.
- Test candidate owner, owning company user, unrelated company user, and admin.

#### P0.6 — Application state and job counters are not atomic

**Files:** `src/controllers/applicationController.js`, `src/models/Application.js`, `src/models/Job.js`

Creating an application and incrementing `Job.totalApplications` are separate operations. Withdrawing an application and decrementing the counter are also separate operations.

**Risk**
- The application can be created while the counter increment fails.
- The application can be deleted while the decrement fails.
- Concurrent requests can race, even though the unique compound index helps prevent duplicate applications.
- Counters may drift over time.

**Required action**
- Prefer a MongoDB transaction for application create/delete plus counter maintenance when the deployment topology supports transactions.
- Alternatively treat `totalApplications` as a derived/repairable aggregate and provide a reconciliation job.
- Handle duplicate-key error `11000` as a conflict in addition to the pre-check query. The unique index is the concurrency-safe enforcement layer.
- Do not decrement below zero.
- Add concurrency tests and a counter-reconciliation test.

---

### P1 — Fix before calling the API production-grade

#### P1.1 — Logout does not invalidate a JWT and sends two responses

**File:** `src/controllers/authController.js`

The logout handler calls `sendSuccess` and then calls `res.status(200).json(...)` again. The second response attempts to write after the response has already been sent. The code comment also correctly acknowledges that the JWT remains valid because no blacklist/session revocation mechanism exists.

**Required action**
- Send one response only.
- Either rename/document logout as client-side token deletion or implement server-side revocation.
- If revocation is required, use a token ID/jti denylist with expiration in Redis, or switch to refresh-token/session storage.
- Add a test confirming the handler returns exactly one response and define post-logout token behavior.

#### P1.3 — Cache key invalidation and Redis operational safety need redesign

**File:** `src/middleware/cache.js`

Issues visible in the implementation:
- Invalidation uses Redis `KEYS`, which can block Redis while scanning a large keyspace.
- Job cache invalidation needs to be performed for every relevant mutation, not only the scheduled expiry task.
- Cache keys use raw `req.originalUrl`; there is no explicit namespace/version, normalization, or invalidation strategy per resource.
- Cache middleware assumes Redis is usable and catches errors, but `redis` is always an instantiated client object, so `if (!redis)` is not a meaningful availability check.
- Console logging is mixed with the Winston logger.
- Cache responses should never accidentally include request-specific or private data. Keep cache middleware limited to deliberately public GET routes.
- Redis client connection state and command failures should be handled consistently.

**Required action**
- Replace `KEYS` with `SCAN` or maintain explicit versioned/resource keys.
- Add invalidation for job create/update/delete and company changes that affect public job representations.
- Define a cache key policy including query string, locale/tenant if applicable, and API version.
- Add cache tests for hit, miss, TTL expiry, Redis down, stale data after mutations, and key isolation.
- Use logger abstraction throughout.
- Consider a circuit-breaker/fail-open policy, with bounded timeouts.

#### P1.4 — MongoDB sanitizer is brittle and may mutate request objects unsafely

**File:** `src/app.js`

A custom recursive sanitizer deletes keys beginning with `$` or containing `.` from body, params, and query. This is not a substitute for strict schema validation and has edge cases around nested values and special objects. It also attempts to mutate `req.query`, which is framework-managed and should not be treated as a general mutable object.

**Required action**
- Prefer allowlisted Joi validation and safe query construction.
- Never pass raw client objects into MongoDB filters or update operators.
- Use a maintained sanitizer only if justified by the actual query patterns and supported by the installed Express/Mongoose versions.
- Do not sanitize path parameters by mutation; validate ObjectId/route params separately.
- Add injection-oriented tests for nested objects, arrays, query operators, regex input, and unexpected keys.

#### P1.5 — Job filters and sort parameters are not fully validated

**File:** `src/controllers/jobController.js`

The list handler parses pagination and builds filters manually, but the route does not attach a query validator. The sort parameter is passed directly to Mongoose `.sort(sort)`, and `city` becomes a regular expression from user input.

**Risk**
- Invalid numeric values can become `NaN`.
- Sort input should be constrained to known fields/directions.
- Regex input may produce expensive patterns or unexpected behavior.
- Salary range semantics may be wrong for range overlap (e.g. a job with min/max salary intersecting the candidate's range).

**Required action**
- Add a Joi query schema for `search`, `jobType`, `experienceLevel`, `city`, `minSalary`, `maxSalary`, `page`, `limit`, and `sort`.
- Bound search and city string lengths.
- Escape regex metacharacters if regex search is kept.
- Whitelist sort fields and directions; reject arbitrary sort objects/strings.
- Define and test salary interval overlap semantics.
- Add tests for zero, negative, empty, non-numeric, huge page/limit, and malformed sort inputs.

#### P1.6 — Job/company list endpoints need pagination and projection controls

**Files:** `src/controllers/companyController.js`, `src/controllers/jobController.js`, `src/controllers/applicationController.js`

Some list endpoints return all companies, all jobs by company, or all of a user's jobs without pagination. Public company list populates account data. Unbounded data reads become a reliability and cost issue as data grows.

**Required action**
- Add consistent pagination, bounded limits, filtering, and sorting to list endpoints.
- Use explicit projections for all public and role-specific response payloads.
- Add indexes that match real query shapes, then verify with explain plans against representative data.

#### P1.7 — Email HTML interpolates user- and database-controlled values without escaping

**File:** `src/utils/email.js`

Candidate names, job titles, company names, and status data are interpolated directly into HTML templates.

**Risk**
- HTML injection in email clients and misleading email content if untrusted data contains markup.
- Email delivery is synchronous in the request path despite comments calling it non-blocking. The `try/catch` prevents failure propagation but still waits for the send to finish.

**Required action**
- HTML-escape all interpolated values.
- Validate status against an explicit configuration map.
- Use a reusable transporter with connection verification and controlled timeout/retry settings.
- Send email through a durable background queue/outbox for production rather than blocking API requests.
- Add tests for HTML escaping and mail provider failures.

#### P1.8 — Email configuration does not match the README and environment sample

**Files:** `src/utils/email.js`, `.env.example`, `README.md`

The README documents `EMAIL_FROM`, while the committed `.env.example` shown in the repository does not include it. The email code expects it. Similar configuration drift exists for `REDIS_URL`, which is documented but the example emphasizes host/port values.

**Required action**
- Make `.env.example` the authoritative list of supported configuration.
- Add `EMAIL_FROM`, `CLIENT_URL`, `REDIS_URL` (or the host-based alternative), and all runtime-required variables.
- Validate required production variables at startup and fail with actionable messages.
- Parse `EMAIL_PORT` as a number and make TLS/secure mode depend on the configured port/provider.
- Do not log secret values.

#### P1.9 — Database connection lifecycle and logging are inconsistent

**File:** `src/config/db.js`

The database module uses `console.log/error`, while other parts use Winston. It exits the process inside the connector on initial failure. Connection event handling is minimal and there is no explicit shutdown close of MongoDB.

**Required action**
- Use the shared logger.
- Keep process-exit decisions in the composition root/startup layer.
- Log connection lifecycle events without including credentials.
- Handle connection errors and shutdown explicitly.
- Set deliberate Mongoose connection options appropriate to the deployed Mongoose version.
- Add startup failure and reconnect tests where practical.

#### P1.10 — Graceful shutdown is incomplete

**File:** `server.js`

The server handles `SIGTERM` but not `SIGINT`; it closes the HTTP server but does not close MongoDB/Redis or stop scheduled jobs. It also does not set a shutdown timeout in case active requests hang.

**Required action**
- Implement a single idempotent shutdown function.
- Stop accepting requests, await in-flight requests, stop cron schedules, close Redis and MongoDB, then exit.
- Handle `SIGTERM`, `SIGINT`, and fatal process events separately.
- Add a bounded shutdown timeout and log shutdown outcomes.

#### P1.11 — Redis TLS disables certificate verification

**File:** `src/config/redis.js`

The Redis URL branch sets `tls: { rejectUnauthorized: false }`. This disables normal certificate validation and weakens protection against TLS interception.

**Required action**
- Remove this override unless a provider-specific documented exception is proven necessary.
- Use standard CA validation or explicitly configure the provider's CA bundle.
- Verify encrypted Redis connections in deployment.
- Add a configuration test for TLS behavior.

#### P1.12 — Rate limiting is not shared across instances

**File:** `src/middleware/rateLimiter.js`

The limiter configuration does not specify a shared Redis store. The default in-memory store is per process. In multi-instance deployment, an attacker can distribute requests across instances and each instance tracks its own count.

**Required action**
- Configure a shared store (Redis) for production if multiple replicas are possible.
- Configure trusted proxy behavior correctly for Railway/reverse proxy deployments, otherwise IP extraction/rate limiting may be inaccurate.
- Use stricter, separate limits for login, registration, password reset, and upload routes.
- Consider account/email-based throttling in addition to IP limits, without enabling account enumeration.
- Add rate-limit tests.

#### P1.13 — Resume upload validation only checks the client MIME type

**File:** `src/middleware/upload.js`

The upload filter checks `file.mimetype === 'application/pdf'` and a 5 MB limit. MIME type is supplied by the client and is not enough to prove the file is a valid PDF.

**Required action**
- Validate file signature/magic bytes after receiving the file.
- Consider malware scanning/quarantine and content-disposition controls for downloads.
- Ensure Cloudinary raw resource delivery and access policies match the privacy requirements for resumes.
- Keep resume URLs private or signed if resumes contain personal data.
- Delete uploaded files when downstream application creation fails, to avoid orphaned uploads.
- Add tests for spoofed MIME types, invalid PDF bytes, large files, and storage failure.

#### P1.14 — Application status updates allow arbitrary transitions

**File:** `src/controllers/applicationController.js`, `src/validators/applicationValidator.js`

The update path accepts a status value and assigns it to the application. The schema enum prevents unknown values, but there is no state-machine rule preventing invalid transitions (for example, rejected to accepted, accepted to pending, or repeated transitions) or requiring a reason/audit trail.

**Required action**
- Define permitted status transitions.
- Record who changed the status, when, from/to values, and optional company note.
- Decide whether accepted/rejected applications are terminal.
- Ensure only the owning company/admin can transition an application.
- Add transition matrix tests.

#### P1.15 — Company ownership and company deletion cascade behavior need an explicit policy

**Files:** `src/controllers/companyController.js`, `src/models/Company.js`, `src/models/Job.js`, `src/models/Application.js`

Deleting a company currently deletes only the company record. Jobs and applications that reference it may remain orphaned. The desired product behavior is not documented.

**Required action**
- Decide whether company deletion is soft delete, archive, or cascading deletion.
- Prefer soft deletion/archive for an employment platform so historical applications remain auditable.
- Define how associated jobs are closed and whether candidates can still see existing applications.
- Add integrity tests for the chosen lifecycle.

#### P1.16 — README contains factual drift and unverified production claims

**File:** `README.md`

Examples:
- Badges describe Express 4.x while `package.json` declares Express 5.x.
- The README says the CI pipeline runs tests, but the workflow does not run a test suite.
- It describes a custom NoSQL sanitizer and caching features more broadly than the implementation guarantees.
- It says the API has “4-layer token verification”; the described checks are useful but should not be marketed as a special security guarantee.
- The README project structure does not match the tracked tree exactly (for example, casing/spelling of `ratelimiter.js`, and a mismatch for validator naming).
- The README's live URL and current deployment status were not verified as part of this static review.
- The README describes a production-grade API, but the code and CI gaps identified in this report do not support that claim yet.

**Required action**
- Rewrite the README only after the behavior and tests are corrected.
- Use shields generated from actual versions/workflows.
- Label the deployment URL as a live endpoint only after a runtime health check.
- Document real request examples, multipart upload format, error envelope, pagination, role behavior, and environment variables.
- Keep architecture diagram and directory tree generated/verified from the actual code.

---

## 4. Deployment, Docker, and CI findings

### 4.1 GitHub Actions workflow

**File:** `.github/workflows/deploy.yml`

Current checks:
- Checkout.
- Setup Node 20.
- `npm install`.
- `node --check server.js`.
- Require `./src/app`.
- Deploy to Railway on pushes to main, if the previous job passes.

**Gaps**
- No test framework or test execution.
- No lint step, despite a `lint` script existing.
- No dependency audit or dependency update policy.
- No integration tests against MongoDB/Redis or test doubles.
- Requiring the app does not verify database connection, route behavior, authorization, validation, or startup/shutdown.
- The pipeline uses `npm install` rather than deterministic `npm ci`.
- No build artifact/image validation or container build test.
- The deployment job does not show a protected environment approval gate.
- No post-deployment smoke test against the deployed health/readiness endpoints.
- No rollback or deployment verification step is visible.

**Required CI design**
1. Install with `npm ci`.
2. Run formatting/lint checks.
3. Run unit tests.
4. Run integration tests using service containers or isolated test infrastructure.
5. Run dependency and secret scanning.
6. Build the Docker image.
7. Run a container smoke test.
8. Deploy only from the protected main branch after all gates pass.
9. Run post-deploy health/readiness and a minimal API smoke test.
10. Record deployment SHA and provide a rollback procedure.

### 4.2 Dockerfile

**File:** `Dockerfile`

Current image uses `node:20-alpine`, installs production dependencies with `npm install --production`, copies the repository, creates a logs folder, and starts the server.

**Gaps**
- Uses `npm install` instead of deterministic `npm ci --omit=dev`.
- Runs as root by default.
- No explicit production environment.
- Copies the full build context unless excluded by `.dockerignore`; verify that local secrets, Git metadata, and local artifacts cannot enter the image.
- No health check.
- No image metadata/labels or explicit minimal runtime file set.

**Required action**
- Use a multi-stage build if it materially reduces image size.
- Run as the built-in non-root `node` user.
- Use `npm ci --omit=dev`.
- Copy only required runtime artifacts.
- Add a health check or rely on platform health checks with a documented endpoint.
- Pin or regularly update base images through automation and rebuild for security patches.
- Confirm that the runtime has write access only where required.

### 4.3 Docker Compose

**File:** `docker-compose.yml`

**Gaps**
- `depends_on` starts Redis before/with API but does not wait for Redis readiness.
- Redis has no health check, authentication, or production network isolation.
- MongoDB is external, which is acceptable, but local-development requirements are not fully documented.
- Ports are published broadly on the host.
- API container environment omits `CLIENT_URL` and `EMAIL_FROM`.
- Redis TLS is disabled in the URL path; local Compose uses non-TLS Redis, but these modes should be explicit.
- Container names make parallel isolated environments and CI execution more cumbersome.

**Required action**
- Add Redis health checks and health-based dependency conditions supported by the chosen Compose version.
- Use Compose secrets or environment injection carefully; never hard-code secrets in YAML.
- Bind development-only services to localhost where possible.
- Add separate development/test/production configuration rather than using one compose file for every scenario.
- Document the external MongoDB requirement, or optionally provide a local MongoDB service for development.
- Use service names rather than fixed container names.

### 4.4 Configuration validation

**File:** `.env.example`

The example does not list all variables used by code/documentation. Introduce a central configuration module that:
- Parses and validates all values once at process startup.
- Distinguishes required production values from optional integrations.
- Validates numeric ports, JWT expiration, secrets, URLs, and allowed origins.
- Fails fast with field-specific messages but never prints secret values.
- Provides safe defaults only for non-sensitive development settings.

---

## 5. Security review checklist

The source already includes Helmet, JWT, bcrypt, Joi, rate limiting, and role middleware. Those are useful primitives, but production security depends on their correct composition.

| Area | Assessment | Required hardening |
|---|---|---|
| Authentication | JWT and bcrypt exist | Add secure admin bootstrap, revocation strategy, password policy, auth tests |
| Authorization | Role middleware and some ownership checks exist | Fix populated-company ownership check; test every resource boundary |
| Mass assignment | Update handlers pass request bodies to model update | Strict DTO/allowlist per operation |
| Public PII | Public company responses include user email | Remove private email projection |
| Input validation | Joi body validation exists | Validate query/params/files; strict unknown-key behavior |
| NoSQL injection | Custom sanitizer exists | Prefer allowlists and query construction; test nested/operator inputs |
| CORS | Uses CLIENT_URL or wildcard | Fail closed in production; explicit allowed origins |
| Rate limiting | Express rate limiter exists | Shared production store and trusted proxy configuration |
| JWT secrets | Read from environment | Validate entropy/required presence at startup; never use weak defaults |
| Resume uploads | MIME + size check | Verify PDF signature, privacy, scanning, cleanup |
| Email HTML | Raw interpolation | Escape HTML values |
| Logging | Winston + Morgan | Avoid PII/token logging, correlation IDs, log retention strategy |
| Transport security | Redis TLS verification disabled | Restore certificate validation |
| Dependency security | No CI audit visible | Automated audit and Dependabot/Renovate policy |
| Secrets | .env template only | Verify Git history and CI logs for accidental secrets; rotate any exposed credentials |

**Additional checks for a real deployment**
- Confirm TLS at the edge and HTTPS-only external traffic.
- Confirm proxy/IP handling for Railway.
- Ensure stack traces and internal exception detail never reach clients.
- Confirm resume access is authorized and signed URLs expire.
- Ensure database user has least privilege and network access is restricted.
- Ensure production MongoDB backups and restore drills exist.
- Define data retention/deletion policy for candidate profiles, resumes, and applications.

---

## 6. API behavior and product completeness

This repository exposes API endpoints only. A complete job-board product still needs a separate UI/client and clear API contract.

### Candidate workflows to verify
- Registration, login, current-user profile.
- Search/filter/sort/paginate jobs.
- View public job and company detail.
- Apply with PDF and cover letter.
- Prevent duplicate application under concurrent requests.
- View own applications and status history.
- Withdraw an application under the product's policy.
- Securely access/download the exact resume submitted at application time.

### Company workflows to verify
- Create/update company profile.
- Public profile visibility and verification badge policy.
- Create, edit, close, reopen, and delete/archive job.
- View applications for only its own jobs.
- Read candidate profiles only for applications to owned jobs.
- Update application statuses through permitted transitions.
- View useful application counts and pagination.

### Admin workflows to verify
- Secure initial admin provisioning.
- Verify/suspend companies.
- Moderate job postings.
- Manage users and abuse reports if in product scope.
- Inspect audit trail for sensitive changes.

### Missing product/contract artifacts
- OpenAPI specification with schemas, auth requirements, error responses, upload constraints, and examples.
- Versioned API contract and compatibility policy.
- UI repository or client application, if the intended deliverable includes user-facing screens.
- Seed data/demo accounts for safe local evaluation.
- Product requirements for status transitions, account deletion, job expiry, and data retention.

---

## 7. Test strategy — minimum coverage required

There is no visible test suite in the current tracked tree. A production-readiness effort should add tests before attempting broad refactoring.

### Unit tests
- Validators: valid/invalid registration, job, company, application, query and param inputs.
- JWT signing/verification and expiry.
- Authorization helper and ownership policies.
- Status transition state machine.
- HTML escaping in email templates.
- Cache key generation and invalidation matching.

### Integration tests
- Register/login/current user.
- Public company payload does not expose private email.
- Company creates only its own profile.
- Job CRUD rejects cross-company access.
- Candidate applies once, including concurrent duplicate attempts.
- Candidate cannot view another candidate's application.
- Company can view only its own job applications.
- Company ownership check works with populated documents.
- Application status update and notification behavior.
- Upload rejects missing/invalid/oversized files.
- Application create/withdraw updates count consistently.
- Cache is invalidated by all relevant writes.
- Redis unavailable does not make public job reads fail.
- Health and readiness endpoints report correct dependency status.

### Security/regression tests
- Attempt role escalation during registration.
- Attempt mass assignment of `postedBy`, `company`, `isVerified`, `totalApplications`, and status fields.
- Attempt access using another user's IDs.
- Attempt malformed Mongo ObjectIds.
- Attempt operator injection in query/body.
- Verify public response projections.
- Verify rate limiter across multiple app instances if deployed horizontally.

### Suggested scripts
Add scripts that match the actual test tooling; do not leave placeholder commands:

```json
{
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js",
    "lint": "eslint .",
    "test": "jest --runInBand",
    "test:unit": "jest --selectProjects unit",
    "test:integration": "jest --selectProjects integration",
    "test:coverage": "jest --coverage"
  }
}
```

The example is illustrative. Pick Jest or Vitest/supertest based on the team's needs and lock compatible versions. Do not copy these script names unless the corresponding configuration and dependencies are installed.

---

## 8. README/documentation remediation

The README is substantial, but length is not the same as accuracy. Rebuild it from verified behavior after fixes.

### README must include
- Accurate project title and one-sentence purpose.
- Current stack versions and supported Node version.
- Honest status label (prototype, active development, or production).
- Actual architecture diagram and actual file tree.
- Prerequisites and reproducible local setup.
- Complete environment variable table including required/optional status and examples that contain no real secrets.
- Health and readiness behavior.
- API endpoint table matching route definitions.
- Example cURL requests for registration, login, job search, company setup, job posting, multipart resume application, and status update.
- Request/response schemas and common HTTP errors.
- Pagination/filter/sort rules.
- Auth and ownership rules for each role.
- File upload size/type/privacy limitations.
- Docker and CI commands that work on a clean checkout.
- Deployment instructions with secrets configured through the platform.
- Test, lint, coverage, and security scan commands.
- License and contribution instructions.
- Screenshots only if there is a separate actual UI.

### Remove or correct
- Express 4 badge; package declares Express 5.
- Claims that tests run until a real test suite is part of CI.
- Claims of rotating file transports unless file rotation is actually configured.
- Statements that imply JWT logout invalidates the token.
- Any unverified live deployment claim.
- Directory names and files that do not match the Git tree.
- Any feature description not supported by implementation and tests.

---

## 9. Prioritized remediation roadmap

### Phase 0 — Correctness and authorization (P0)
1. Remove duplicate `applyToJob`; settle multipart contract.
2. Fix populated company ownership comparison in `getApplication`.
3. Remove public user email projection.
4. Implement DTO/field allowlists for company/job create/update.
5. Define secure first-admin provisioning.
6. Make application/counter changes transaction-safe or explicitly repairable.
7. Fix logout's double-response bug and document token invalidation behavior.

**Exit gate:** Tests prove role/resource boundaries and application workflows behave correctly under ordinary and concurrent requests.

### Phase 1 — Reliability and security (P1)
1. Redesign cache invalidation and fail-open behavior.
2. Validate query/route params and whitelist sorting.
3. Add HTML escaping and background email delivery.
4. Harden PDF upload and resume privacy.
5. Fix Redis TLS certificate validation.
6. Add shared rate-limiter store and proxy configuration.
7. Add consistent structured logging and graceful shutdown.
8. Define company/job/application lifecycle and status transitions.

**Exit gate:** Integration/security regression tests pass; dependency outage behavior is documented and bounded.

### Phase 2 — Engineering foundations
1. Add unit/integration/security tests and coverage.
2. Add central environment validation.
3. Add OpenAPI spec.
4. Add CI gates: lint, tests, audit, Docker build, smoke tests.
5. Add readiness check distinct from liveness.
6. Add dependency update automation and secret scanning.
7. Add operational documentation: backup/restore, deployment, rollback, incident response.

**Exit gate:** A clean checkout can be installed, tested, containerized, started, health-checked, and deployed using documented commands.

### Phase 3 — Refactor and scale deliberately
1. Introduce service/repository boundaries for feature modules.
2. Add background queue/outbox for emails and long-running tasks.
3. Add audit trail for company verification and application status changes.
4. Add database indexes only after verifying query plans.
5. Add metrics/tracing and alerting.
6. Add frontend/client in a separate app or repository if the product requires UI.

**Exit gate:** No major behavior changes without contract tests; operational metrics and runbooks exist.

---

## 10. Production release checklist

### Code and architecture
- [ ] Duplicate handler removed.
- [ ] Explicit DTO/allowlist for every write endpoint.
- [ ] Ownership policies tested for every role/resource.
- [ ] Public/private response projections reviewed.
- [ ] Application counters transaction-safe or reconciled.
- [ ] Status transition rules and audit history implemented.
- [ ] No unbounded list endpoints.

### Security
- [ ] Admin bootstrap documented and verified.
- [ ] JWT secret validated and strong.
- [ ] Logout/revocation semantics documented and tested.
- [ ] CORS allowlist set in production.
- [ ] Shared rate limiting configured.
- [ ] Query and path validation enabled.
- [ ] PDF signature validation and resume access policy verified.
- [ ] Email HTML escaping added.
- [ ] Redis TLS verification enabled.
- [ ] Dependency and secret scans pass.

### Reliability/operations
- [ ] MongoDB/Redis health/readiness policy defined.
- [ ] Graceful shutdown closes HTTP, cron, Redis, and MongoDB.
- [ ] Cache invalidation covers all mutations.
- [ ] Logs are structured, redacted, and retained appropriately.
- [ ] Metrics, alerts, and trace/correlation IDs exist.
- [ ] Database backup and restore drill completed.
- [ ] Deploy and rollback procedures documented.

### Delivery and documentation
- [ ] `npm ci` works on a clean checkout.
- [ ] Lint and unit/integration tests pass in CI.
- [ ] Docker image builds and runs as non-root.
- [ ] Post-deploy smoke test passes.
- [ ] README accurately reflects implementation.
- [ ] OpenAPI contract matches tested routes.
- [ ] UI presence/absence is clearly documented.

---

## 11. Final verdict

The repository has a credible foundation for a Node/Express job-board API, but the current source does not justify the README's production-grade positioning. The highest-risk problems are not the naming of folders; they are request-body trust, ownership validation, public data exposure, duplicate handler logic, multi-write consistency, cache invalidation, and the lack of a real automated test gate.

**Do not start with a cosmetic folder restructure.** Fix behavior and authorization first, then introduce tests, then refactor around stable module boundaries. A production-level structure is valuable only when it makes correctness, testability, and operational ownership better.

**Audit limitation:** No runtime tests, live endpoint checks, visual/browser tests, database inspection, dependency vulnerability scan, secret-history scan, or deployment verification were performed in this review. Those remain explicit follow-up verification tasks.
