# API reference

Base path `/api/v1`. `tests/integration/apiDocs.test.js` fails when a route is missing here or listed here but gone.

- Send `Authorization: Bearer <token>`. Roles: `candidate`, `company`, `admin`.
- Success: `{success: true, data, meta?}`. Failure: `{success: false, message, errors?: [{field, message}]}`.
- Every answer has `X-Request-Id`; the same id is in the logs of the API and the AI service.
- Lists take `page` and `limit` (at most 50, or 100 for personal lists) and return `meta {total, page, limit, totalPages, hasNext, hasPrev}`.
- 400 bad input, 401 not signed in, 403 not allowed, 404 not found, 409 conflict, 413 too large, 429 too many requests, 503 a service is away.
- A `company` account needs an existing company profile for everything marked **C**; otherwise 403.

## Accounts

| Route | Who | Notes |
|---|---|---|
| `POST /auth/register` | all | `{name, email, password, role}`; sends a confirmation link |
| `POST /auth/login` | all | 10 failures per address, 20 per account, in 15 minutes |
| `POST /auth/logout` | all | 503 when the session could not be ended |
| `POST /auth/forgot-password` | all | `{email}`; same answer whether or not the account exists; 503 without email service |
| `POST /auth/reset-password` | all | `{token, password}`; link works once, for 30 minutes |
| `POST /auth/verify-email` | all | `{token}`; link works once, for 24 hours |
| `GET /auth/me` | signed in | |
| `PATCH /auth/password` | signed in | `{currentPassword, newPassword}`; returns a new token and ends all other sessions |
| `POST /auth/resend-verification` | signed in | |
| `DELETE /auth/account` | candidate | `{password}`; deletes profile, files, analyses and applications |

## Candidates

| Route | Who | Notes |
|---|---|---|
| `GET /candidates/profile` | candidate | |
| `PATCH /candidates/profile` | candidate | Links must be http(s); dates must be in order |
| `PATCH /candidates/discoverability` | candidate | `{isDiscoverable}`, off by default |
| `GET /candidates/resumes` | candidate | Never contains the storage address |
| `POST /candidates/resumes` | candidate | PDF in `resume`, 5 MB, 10 files |
| `PATCH /candidates/resumes/:resumeId/default` | candidate | |
| `DELETE /candidates/resumes/:resumeId` | candidate | Also deletes its analysis |
| `GET /candidates/resumes/:resumeId/download` | candidate | Link valid for 5 minutes |

## Companies

| Route | Who | Notes |
|---|---|---|
| `GET /companies` | public | |
| `GET /companies/:id` | public | |
| `GET /companies/me/profile` | company, admin | 404 before a profile exists |
| `POST /companies` | company | After a deletion it creates a new, unverified profile |
| `PATCH /companies/:id` | owner, admin | Renaming a verified company, or editing a rejected one, needs a new review |
| `DELETE /companies/:id` | owner, admin | Closes its jobs |
| `PATCH /companies/:id/verify` | admin | |

## Jobs

| Route | Who | Notes |
|---|---|---|
| `GET /jobs` | public | Filters `search, city, skills, jobType, experienceLevel, isRemote, minSalary, maxSalary, sort`; open jobs only |
| `GET /jobs/smart-search` | public | `q` in plain words; falls back to keywords |
| `GET /jobs/:id` | public | No drafts, hidden salaries or moderation details |
| `GET /jobs/company/:companyId` | public | |
| `GET /jobs/my/posted` | company, admin | |
| `POST /jobs` | company | `status` is `active` or `draft` |
| `PATCH /jobs/:id` | owner, admin **C** | A job taken offline by an administrator can only be reactivated by one |
| `DELETE /jobs/:id` | owner, admin **C** | 409 when it has applicants: close it instead |

## Applications

| Route | Who | Notes |
|---|---|---|
| `POST /applications/job/:id` | candidate | PDF in `resume`, or `resumeId`; `coverLetter` |
| `GET /applications/my` | candidate | |
| `DELETE /applications/:id/withdraw` | candidate | Cancels its interviews and tells the company |
| `GET /applications/company` | company **C** | Filters `status, jobId` |
| `GET /applications/job/:jobId` | owner, admin **C** | |
| `GET /applications/:id` | applicant, company, admin **C** | Private notes for the company only |
| `GET /applications/:id/resume` | applicant, company, admin **C** | Link valid for 5 minutes |
| `PATCH /applications/:id/status` | owner, admin **C** | 400 for a step that is not allowed, 409 when someone else was faster |
| `POST /applications/:id/notes` | owner, admin **C** | `{text}` |

## Interviews

| Route | Who | Notes |
|---|---|---|
| `GET /interviews` | signed in | Candidates do not see the notes |
| `POST /interviews` | owner, admin **C** | `scheduledAt` needs a timezone offset; `timezone` is an IANA name |
| `PATCH /interviews/:id` | owner, admin **C** | New details, or `{status: "completed"}` once its time has come |
| `PATCH /interviews/:id/cancel` | owner, admin **C** | `{reason}` is shown to the candidate |

## Notifications

| Route | Who | Notes |
|---|---|---|
| `GET /notifications` | signed in | Also `unreadCount` |
| `PATCH /notifications/read-all` | signed in | |
| `PATCH /notifications/:id/read` | signed in | |

## AI

Estimates are decision support. Nothing here changes an application.

| Route | Who | Notes |
|---|---|---|
| `POST /ai/resumes/:resumeId/process` | candidate | 202, then poll the analysis |
| `GET /ai/resumes/:resumeId/status` | candidate | |
| `GET /ai/resumes/:resumeId/analysis` | candidate | Skills with the sentences they come from |
| `GET /ai/recommended-jobs` | candidate | Up to 10 open jobs with reasons; 404 without a resume, 409 before it is analyzed |
| `GET /ai/career-gap` | candidate | `jobId` or `role`, optional `resumeId` |
| `GET /ai/roles` | candidate | |
| `POST /ai/matches` | candidate, company **C**, admin | `{jobId, resumeId}` or `{applicationId}`; 200 with the result or 202 |
| `GET /ai/matches/:matchId` | same people | |
| `GET /ai/applications/:applicationId/match` | applicant, company **C**, admin | |
| `POST /ai/jobs/:jobId/analyze` | owner, admin **C** | |
| `GET /ai/jobs/:jobId/analysis` | signed in | Drafts for the owner only |
| `GET /ai/processing/:jobRecordId` | owner of the work | |
| `POST /talent/search` | company | 60 searches per account in 15 minutes; other companies' applicants are never included |

## Administration

| Route | Who | Notes |
|---|---|---|
| `GET /admin/overview` | admin | |
| `GET /admin/users` | admin | Filters `role, isActive, search` |
| `PATCH /admin/users/:id/status` | admin | `{isActive}`; not for yourself |
| `GET /admin/companies` | admin | Filters `verificationStatus, search` |
| `PATCH /admin/companies/:id/reject` | admin | `{reason}` is shown to the company |
| `GET /admin/jobs` | admin | Filters `status, search` |
| `PATCH /admin/jobs/:id/moderate` | admin | `{status, reason}` |
| `GET /admin/audit-events` | admin | |

Outside `/api/v1`: `GET /health`, `GET /api/health` (process is up) and `GET /api/readyz` (database and Redis answer).
