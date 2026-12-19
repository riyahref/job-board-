# Known Issues and Risk Register

Status is as of Phase 4.9; the current register is `docs/phase-4.9/FINAL_RISK_REGISTER.md`. "Fixed" means covered by a test named in `docs/phase-4/TEST_EXECUTION_REPORT.md`.

## Found during handover

| ID | Sev | Issue | Status |
|---|---|---|---|
| HO-01 | P0 | Resume and match jobs could never be queued (BullMQ id format); records stuck in QUEUED | Fixed |
| HO-02 | P1 | Re-running a finished job was silently ignored because BullMQ kept the old id | Fixed |
| HO-03 | P1 | A candidate could pass any `applicationId` to `/ai/matches`, and that match would then be served to the recruiter of that application | Fixed |
| HO-04 | P1 | A recruiter could score an applicant against any job, and against the candidate's default resume rather than the one submitted | Fixed |
| HO-05 | P1 | Matches were never recalculated after a job was edited or the algorithm changed | Fixed |
| HO-06 | P1 | Parser attributed skills to jobs and projects that did not mention them | Fixed |
| HO-07 | P1 | Deleting a resume left its parsed content and scores in the database | Fixed |
| HO-08 | P2 | Any logged-in user could read the analysis of a draft job | Fixed |
| HO-09 | **P1** | **Resume links do not expire.** `cloudinary.url()` ignores `expires_at`. Likely fix: `private_download_url`, verified against a real account, together with the Cloudinary 2 upgrade | **Open** |
| HO-10 | **P1** | **Deactivated users keep access until their token expires (up to 7 days).** `protect` does not check `isActive` | Fixed in Phase 4.9 |
| HO-11 | P1 | All work since Phase 1 is uncommitted | **Open, owner action** |
| HO-12 | P1 | Deleting a saved resume also deletes the file behind submitted applications | Fixed in Phase 4.9 |
| HO-13 | P2 | Compose falls back to a known `AI_INTERNAL_SECRET` (in use locally) and `JWT_SECRET` | Open; must be set before staging |
| HO-14 | P2 | `GET /jobs/company/:id` and `GET /jobs/:id` return draft jobs publicly | Fixed in Phase 4.9 |
| HO-15 | P2 | Recruiter "Pause" fails: validator omits `paused` | Fixed in Phase 4.9 |
| HO-16 | P2 | `GET /jobs/:id` clears the whole jobs cache on every uncached view | Fixed in Phase 4.9 |
| HO-17 | P3 | Duplicate `getApplicationResume` / `addRecruiterNote`; password reset fields unused; unbounded `sort` parameter | Open |
| HO-18 | P2 | Global limit of 100 requests / 15 min / IP is tight for a single-page app that polls | Open; polling in Phase 4 is bounded |

The remaining open items sit in authentication, storage or core job code outside the approved Phase 4 scope, so they are recorded rather than changed.

## Carried forward, still open

| ID | Item |
|---|---|
| SEC-01r | Seven high container findings (3 API, 1 AI, 3 frontend) as last scanned in Phase 3.4 |
| DEP-01 | Cloudinary 2, Nodemailer 10, React Router 7 |
| OPS-01 | Staging secrets and configuration |
| OPS-02 | TLS termination |
| OPS-03 | Monitoring and alerting |
| OPS-04 | Backups and restore verification |
| P3-LLM-01 | External LLM integration |

## Structural limits

- On Railway the AI worker still shares the API process. Docker Compose runs it separately.
- Application counters are updated without transactions (single-node MongoDB).
- Most Jest tests mock the models; only the Phase 4 live suite uses a real MongoDB and Redis.
- Scanned (image-only) PDFs cannot be read: no OCR.
