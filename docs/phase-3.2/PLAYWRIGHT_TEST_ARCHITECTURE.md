# Playwright Test Architecture — Phase 3.2

**Date:** 2026-12-19  
**Status:** **VERIFIED**

- Config: `tests/e2e/playwright.config.ts` targeting `http://127.0.0.1:3000` (Nginx frontend + `/api` proxy to `http://api:5000`), `workers: 1`, `trace: 'retain-on-failure'`, `screenshot: 'only-on-failure'`.
- Specs:
  - `tests/e2e/candidate/candidate-flow.spec.ts`
  - `tests/e2e/recruiter/recruiter-flow.spec.ts`
  - `tests/e2e/security/isolation-and-ai.spec.ts`
