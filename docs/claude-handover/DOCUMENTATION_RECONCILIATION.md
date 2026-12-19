# Documentation Reconciliation

Claims in the phase reports checked against source and execution on 2026-12-19.

## Confirmed

| Claim | Evidence |
|---|---|
| Jest 22/22, pytest 5/5, Vitest 3/3, ESLint clean, `tsc` clean | Re-run, same results |
| Five healthy containers | `docker ps`, `/api/readyz` through both ports |
| Fail-closed revocation, RBAC, magic-byte check | Source plus tests |
| Job analysis runs end to end | 5 completed records in the dev database |
| Two high npm advisories remain (cloudinary, nodemailer) | `npm audit --omit=dev` |

## Contradicted

| Document | Says | Actual |
|---|---|---|
| `phase-3/PHASE_3_COMPLETION_REPORT`, `phase-3.2/AI_PIPELINE_INTEGRATION_REPORT` ("VERIFIED") | Resume and match pipeline works | Both throw at enqueue: `Custom Id cannot contain :`. Reproduced on a real Redis. The dev database has never held a resume analysis or a match. Reports verified only `JOB_ANALYZE`. |
| `phase-3/TEST_STRATEGY` ("queue idempotency") | Queue covered | Jest replaces the queue with a mock that accepts any id |
| `phase-3/RESUME_PARSING_SPEC` ("without fabricating") | Only source-supported fields | Every experience and project entry was given the first five skills found anywhere in the document |
| `phase-3/MATCHING_ENGINE_SPEC` | "experience relevance", "project relevance" | These counted entries (40 points per job title, 50 per project) and ignored the job entirely |
| `phase-1/SECURITY_HARDENING_REPORT`, API comments ("signed, expiring") | Resume links expire after 300 s | Cloudinary's `url()` ignores `expires_at`; the same URL is produced for any expiry. Links do not expire. |
| `phase-1/P0_REMEDIATION_REPORT` AUD-01 | Duplicate controllers removed | `applyToJob` fixed, but `getApplicationResume` and `addRecruiterNote` are each defined twice |
| `phase-3.4/PHASE_3_4_GATE_DECISION` "SEC-01 closed" | Closed | 0 critical, but 7 high remain. Treated here as open. |
| `README.md` | "Job Board API", 4 route groups, Node only | No mention of HireLens, the frontend, the AI service or Mongo in Compose |

## Not verified

- `docker scout` counts (29→0, 150→7): historical, not re-scanned.
- Anything against live Cloudinary or SMTP: would send data to external accounts.
- Multi-instance rate limiting: accepted from the Phase 3.2 report.

## TRD and plan versus code

| Planned | State |
|---|---|
| Email verification, password reset, refresh tokens | Not implemented |
| OCR fallback, LLM extraction | Not implemented |
| Qdrant and embeddings (plan §10) | Not implemented; reassessed in `docs/phase-4/SEMANTIC_SEARCH_ARCHITECTURE.md` |
| Application stores exact resume version | File reference only, until Phase 4 |
| Multiple recruiters per company | One user per company |
| OpenAPI, ADRs, observability, backups | Not implemented |
