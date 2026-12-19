# Product completion: implementation and gate report

19 December 2026. Covers the four phases of the "complete the product" brief. Deployment was out of scope. Nothing has been committed.

## Decision

| Phase | Gate | Condition |
|---|---|---|
| 1 Foundation | **Pass** | - |
| 2 Product | **Pass, with a condition** | File storage and email have only met local stand-ins, never the real services |
| 3 AI | **Pass as decision support** | Accuracy and fairness on real resumes are unknown |
| 4 Engineering | **Pass** | - |

## Evidence, all run on the final code

| Suite | Result |
|---|---|
| API with mocks | 24 of 24 |
| Live: real MongoDB, Redis, AI service and queue | 75 of 75, twice in a row |
| AI service | 103 of 103 |
| Frontend components | 24 of 24, type check clean, production build succeeds |
| Browser (Playwright) | 8 of 8 |
| Containers: worker, restarts, kills, two workers | 18 of 18 |
| `npm audit`, production packages | API 0, frontend 0 (frontend development tools also 0) |

Two notes. The container checks ran just before the last change to `server.js`; that change was then rebuilt and checked in its container three times. Of the 32 tests first written for phases 1 and 2, 30 failed on the old code, each showing a real defect.

## Phase 1: foundation

| Requirement | Now | Proof |
|---|---|---|
| Redis failure must not skip controls | Sign-in, logout and protected routes answer 503. Public pages keep working | `foundation`, `hardening` |
| Limits across instances | Counters in Redis, shared by two real API processes. Per account when signed in: 600 requests in 15 minutes, 300 per address otherwise | `completion` |
| Password guessing | 10 failures per address, 20 per account | `completion` |
| Configuration | Checked at start. Production refuses the example secrets | Container run, exit code 1 |
| Shutdown | Running requests are answered, then exit code 0 | Container, three runs |
| Errors and logs | One format, no internals shown, one request id across API and AI service | `foundation` |

The container test found a defect in shutdown: connections kept open by clients delayed the stop until the process was killed. Fixed in `server.js`. That check is manual, not in CI.

## Phase 2: product

Added: password change and reset, email confirmation, account deletion for candidates, drafts, job editing, full profile editing, interview changes, withdrawal, administration of users, companies, jobs and the audit log, and paging in all lists.

Main defects fixed:

- An owner could reactivate a job that an administrator had taken offline.
- Two recruiters could both decide one application; now one gets 409.
- Failed storage could leave half-saved applications.
- A person signing in could see cached data of the previous person on that browser.
- Draft jobs, hidden salaries and storage addresses could reach people who should not see them.
- Owners of deleted companies kept access to applicants.

Changed behaviour for API users is in [API.md](API.md): deleting a job with applicants gives 409, interview times need a timezone offset, recruiter routes need a company profile, logout gives 503 when the session could not be ended.

## Phase 3: AI

New: recommended jobs for a candidate, using the same score as the full match and showing the reasons. Analysis, matching, gaps and search existed and were kept. Rules only: no outside AI provider, no invented scores.

Evaluation of the recommendations on **synthetic** data, 8 resumes and 13 jobs, labelled before the first run and not tuned afterwards:

| Measure | Result |
|---|---|
| Best job first | 7 of 7 |
| Order, nDCG@5 | 0.998 (unordered list: 0.313) |
| Suitable jobs found | 100% |
| Shown jobs that are suitable | 78% |

The set is small, clear-cut and by the author of the ranking. One in five shown jobs was a weak fit, mostly people who share only one skill with the job. The other results in `docs/phase-4.9/AI_EVALUATION_ASSESSMENT.md` still hold, including about three in ten skills missed in prose.

## Phase 4: engineering

Existing queue, retry and recovery design kept. Added: indexes for 11 common queries (tested to use an index), removal of processing records after 90 days, request logs with timing, and an API reference that a test keeps complete.

Response times on the development computer, one request at a time, with 20,000 jobs, 100,000 applications and 100,000 notifications:

| Request | Median | 95th percentile |
|---|---|---|
| Open jobs | 37 ms | 50 ms |
| Open jobs, word search | 33 ms | 43 ms |
| Open jobs, city and skill | 44 ms | 94 ms |
| Open jobs, cached | 8 ms | 11 ms |
| Company applicants | 25 ms | 37 ms |
| Notifications | 16 ms | 22 ms |
| Recommendations over 1,000 jobs, the most considered | 986 ms | 1,094 ms |

This is not a load test. The interface keeps recommendations for five minutes.

## Not verified

- A real Cloudinary account and real email delivery.
- Vulnerability scan of the container images. The scan was not permitted in this session.
- CI on GitHub; nothing was pushed.
- Behaviour under many simultaneous users.

## Not built

Scanned resumes (OCR), embeddings, outside language models, interview preparation, recruiter assistant, monitoring and alerts. Recruiters cannot delete their own account; an administrator can deactivate it.

## Open risks

Continues `docs/phase-4.9/FINAL_RISK_REGISTER.md`. Closed: R-01, R-05, R-06, HO-13, HO-17, HO-18, DEP-01.

| ID | Sev | Risk | Needed |
|---|---|---|---|
| HO-11 | P1 | All this work is on one computer, uncommitted | Commit to a branch |
| HO-09 | P1 | The API now gives links valid for 5 minutes, tested with a stand-in only | Check on a real account, including files stored earlier |
| R-03 | P2 | Storage and email never tried for real | One upload, application, email and deletion |
| SEC-01r | P1 | Container images not scanned since the rebuild | Scan, then fix |
| R-04 | P1 | Real accuracy and fairness unknown | Consented, independently labelled data |
| R-02 | P2 | CI test jobs do not block deployment | One green run, then one line |
| OPS-01 to 04 | P2 | Hosting setup, monitoring, backups | Deployment phase |
