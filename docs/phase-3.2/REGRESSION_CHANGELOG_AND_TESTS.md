# Regression Test Report — Phase 3.2

**Date:** 2026-12-19

| Suite | Command | Executed | Passed | Failed | Skipped |
|---|---|---:|---:|---:|---:|
| Playwright E2E | `npx playwright test -c tests/e2e/playwright.config.ts` | 3 | 3 | 0 | 0 |
| Backend ESLint | `npm run lint` | 1 | 1 | 0 | 0 |
| Backend Jest | `npm test` | 22 | 22 | 0 | 0 |
| Python pytest | `cd ai-service && python -m pytest -v` | 5 | 5 | 0 | 0 |
| Frontend Typecheck + Build + Vitest | `cd frontend && npm run typecheck && npm run build && npm test` | 3 | 3 | 0 | 0 |
