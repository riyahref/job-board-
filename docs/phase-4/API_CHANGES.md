# API Changes

> Audited in Phase 4.9. Corrections and current behaviour: `docs/phase-4.9/`.

All routes are under `/api/v1`. Response envelopes are unchanged.

## New

| Route | Access | Purpose |
|---|---|---|
| `GET /jobs/smart-search?q=&page=&limit=` | Public | Job search in plain words |
| `POST /talent/search` | Company | Body: `query`, `jobId`, `scope`, `demonstratedOnly`, `page`, `limit` |
| `GET /ai/career-gap?jobId=` or `?role=`, optional `resumeId` | Candidate | Gap analysis. 409 if the resume is not analyzed yet |
| `GET /ai/roles` | Candidate | Target roles |
| `GET /ai/processing/:id` | Requester, admin | Status of queued work |
| `PATCH /candidates/discoverability` | Candidate | `{ isDiscoverable: boolean }` |

## Changed

| Route | Change |
|---|---|
| `POST /ai/matches`, recruiter | Evaluates the **submitted** resume for the application's own job. `jobId` is optional; a different one gives 400. `resumeId` is ignored |
| `POST /ai/matches`, candidate | `applicationId` is ignored. The job must be active |
| `POST /ai/matches`, `GET` match routes | Outdated results are recalculated on request; responses add `isOutdated`, `requirements`, `confidence`, `evaluationStatus`, `notice` |
| `GET /ai/jobs/:id/analysis` | Draft jobs: owner and admin only, otherwise 404 |
| `GET /ai/resumes/:id/analysis` | Adds `isOutdated`, `extractedData.skill_profile`, skill id lists |
| `POST /jobs`, `PATCH /jobs/:id` | Queue a job analysis; response unchanged |
| `POST /applications/job/:id` | Queues an analysis of the submitted resume; response unchanged |
| Any AI route | 503 instead of 500 when the AI service or queue is unavailable |

Existing fields keep their names and types. `dimensions.*.matched` and `skillGaps` can contain alternatives such as `kafka / rabbitmq`. With `evaluationStatus: insufficient_data`, `overallScore` is 0 and must not be displayed.

## Internal (FastAPI, secret required)

New: `POST /api/v1/gap/analyze`, `GET /api/v1/gap/roles`, `POST /api/v1/search/understand`, `POST /api/v1/search/rank`. Inputs now have length limits. `/ready` reports versions.
