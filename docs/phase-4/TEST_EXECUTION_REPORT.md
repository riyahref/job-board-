# Test Execution Report

> Audited in Phase 4.9. Corrections and current behaviour: `docs/phase-4.9/`.

Run on 2026-12-19, Windows 11, Node and Python 3.14 on the host; AI tests repeated in the Python 3.12 image.

| Suite | Before Phase 4 | Now | Command |
|---|---|---|---|
| API, mocked (Jest) | 22 | 23 passed | `npm test` |
| **API, live** | none | 16 passed | `npm run test:live` |
| AI service (pytest) | 5 | 89 passed | `python -m pytest` |
| Frontend (Vitest) | 3 | 15 passed | `npm test` in `frontend` |
| Browser (Playwright) | 3 | 4 passed | see below |
| Lint, type check, frontend build, compose config | pass | pass | |
| Image builds | - | all three build | |

The live suite uses the real app, worker, MongoDB, Redis and AI service. The Phase 3 suites mocked the queue, which is why they passed while resume analysis could not work at all.

## What covers each fixed issue

| Issue | Test |
|---|---|
| HO-01, HO-02 | live: "runs through the real queue and can be run again" |
| HO-03 | live: "a candidate cannot attach a score to someone else's application" |
| HO-04 | live: "a recruiter evaluates the submitted resume, and only for that job" |
| HO-05 | live: "a candidate gets an explained score that refreshes when the job changes" |
| HO-06 | pytest: "skills belong only to the entry that mentions them" |
| HO-07 | live: "withdrawing and deleting a resume removes everything derived from them" |
| HO-08 | live: "a draft analysis is visible to its owner only" |

## Isolation

Temporary MongoDB and Redis containers, with storage and mail credentials replaced by dummies. The development database and running HireLens containers were not touched. Both the live and browser suites refuse databases not named `*_live_test`.

Browser tests: start the stack against such a database, set `E2E_BASE_URL`, `E2E_API_URL`, `E2E_SEED_MONGO_URI`, then `npx playwright test -c tests/e2e/playwright.config.ts`. Without the seed variable the AI spec is skipped.

## Not tested

- Real Cloudinary upload and download, and real email. Resumes came from a local file server.
- Resumes from real people, or PDFs with complex layouts.
- Load, several API instances, and a worker killed mid-job.
- The new CI jobs. They have been parsed but never run, because nothing was pushed.
- Vulnerability scan of the rebuilt images.

`npm audit` (production): API 2 high (Cloudinary, Nodemailer); frontend 1 high and 1 moderate. No dependencies were added or changed in Phase 4.

One API image build failed at the Alpine package step and succeeded unchanged on retry.
