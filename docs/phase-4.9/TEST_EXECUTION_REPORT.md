# Test Execution Report

2026-12-19, Windows 11, Docker Desktop.

| Suite | Result | When |
|---|---|---|
| ESLint | Pass | Final code |
| API, mocked | 23 of 23 | Final code |
| AI service | 100 of 100 | Final code |
| Type check, production build | Pass | Final code |
| Frontend | 16 of 16 | Final code |
| **API, live** | **30 of 31** | **Before the final test correction, see below** |
| Browser | 6 of 6, worker in its own process | Final application code |
| Container runtime | 18 of 18 | Final backend code |
| Compose config | Pass | Final |

## Live suite: one open item

The one failure was an error in a new test: it counted an opted-in candidate left over from an earlier case. The response contained the expected `notSearchable: 1`. The test now searches applicants only. **The corrected suite has not been run**, because Docker stopped responding first. Server code was then changed only in `server.js` and `worker.js`, which this suite does not load.

## Before and after

On the Phase 4 code: 14 of 15 new live tests failed, and the API stayed "not ready" after a Redis restart. Both are fixed.

## Disk incident

While rehearsing CI, downloads of two base images filled the C: drive. Docker Desktop stopped responding, which also made the running HireLens containers unreachable. Project files were checked and are intact. No volume was deleted.

Left behind in Docker by the audit:

- Containers `hl-p4-mongo`, `hl-p4-redis`, `hlci-mongo`, `hlci-redis`, `hlci-ai`
- Image `python:3.12`, possibly part of `node:22`, and build cache

## Not executed

CI jobs on GitHub or in Linux; vulnerability scan; real Cloudinary, email or TLS Redis; load; real resumes; assistive technology.

## Commands

```
npm run lint && npm test
npm run test:live                                   # variables in tests/live/setup.js
cd ai-service && python -m pytest && python -m evaluation.run_eval
cd frontend && npm run typecheck && npm test && npm run build
npx playwright test -c tests/e2e/playwright.config.ts
```
