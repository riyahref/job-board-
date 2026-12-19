# Actual System Architecture

Reconstructed from source as it stood at handover, before Phase 4. Phase 4 changes are in `docs/phase-4/AI_INTELLIGENCE_ARCHITECTURE.md`.

```mermaid
flowchart LR
  B[Browser] --> N[nginx: static React + /api proxy]
  N --> A[Express API]
  A --> M[(MongoDB)]
  A --> R[(Redis: revocation, rate limits, cache, BullMQ)]
  A --> C[Cloudinary: resume PDFs]
  A --> E[SMTP]
  R --> W[BullMQ worker, inside the API process]
  W --> C
  W -->|X-Internal-Secret| P[FastAPI AI service]
  W --> M
```

Points the earlier diagrams get wrong or leave out:

- The worker is **not a separate service**. `server.js` starts it in the API process (concurrency 2), and only if Redis is ready at boot.
- The AI service is stateless: no database, no LLM call, no embeddings. `LLMProvider` is an abstract class with no implementation and no caller.
- MongoDB runs as a single node, so multi-document transactions are unavailable.

## Authentication and authorization

1. `POST /auth/register` (candidate or company only) or `/auth/login` returns a JWT with `userId`, `role`, `jti`, 7-day expiry.
2. `protect` verifies the signature, requires `jti`, checks `revoked:jti:*` in Redis (503 if Redis is down), loads the user, and compares `passwordChangedAt`. It does **not** check `isActive`.
3. `authorize(...roles)` checks the role in the token. Ownership is checked in each controller, via `Job.postedBy` or `Company.user`.
4. `POST /auth/logout` stores the `jti` with the token's remaining lifetime.

The browser keeps the token in `localStorage`. Admins can only be created directly in the database.

## Data flows

**Candidate:** profile (`PATCH /candidates/profile`, allow-listed fields) → upload PDF (`POST /candidates/resumes`, magic-byte check, Cloudinary `authenticated` storage, max 10) → browse jobs → apply with a saved resume or a new upload → track `statusHistory`.

**Recruiter:** one company per user → post job (no verification needed) → list applicants → status change through a fixed transition map → notification, audit event, email.

**Admin:** overview, users, company verification, job moderation, audit events.

**AI (as designed):**

```mermaid
sequenceDiagram
  participant UI
  participant API
  participant Q as BullMQ
  participant AI as FastAPI
  participant DB as MongoDB
  UI->>API: POST /ai/resumes/:id/process
  API->>DB: upsert AIProcessingJob, ResumeAnalysis = QUEUED
  API-xQ: add(jobId "resume:u:r:v") — throws
  Note over API,Q: BullMQ rejects ids whose ":" split is not 3 parts
  Note over DB: record stays QUEUED; later calls return "already in progress"
```

Only `JOB_ANALYZE` (a 3-part id) ever worked. See `KNOWN_ISSUES_AND_RISK_REGISTER.md`, HO-01.

## Collections

| Collection | Key / notable indexes |
|---|---|
| users | `email` unique; embeds `resumes[]`, `education[]`, `experience[]` |
| companies | `user` unique; soft delete |
| jobs | text index on title, description, skills; status, type, level, city |
| applications | `{job, candidate}` unique; stored the resume file reference but not which saved resume it came from |
| resumeanalyses | `{userId, resumeId, parserVersion}` unique; output is a `Mixed` blob |
| jobanalyses | `{jobId, jobContentHash, parserVersion}` unique |
| jobmatches | `{candidateId, resumeId, jobId, scoreVersion}` unique |
| aiprocessingjobs | `idempotencyKey` unique |
| interviews, notifications, auditevents | owner + date indexes |

## API boundaries

All routes are under `/api/v1`: `auth`, `companies`, `jobs`, `applications`, `candidates`, `interviews`, `notifications`, `admin`, `ai`. Plus `/health`, `/api/health`, `/api/readyz`. Envelope: `{ success, data, meta? }`, or `{ success: false, message, errors? }`.
The AI service exposes `/health`, `/ready` and, behind `X-Internal-Secret`, `/api/v1/resumes/parse`, `/api/v1/jobs/parse`, `/api/v1/matching/evaluate`. It has no host port.
