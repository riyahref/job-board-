# Test Data & Fixtures — Phase 3.2

**Date:** 2026-12-19  
**Status:** **VERIFIED**

- Helpers: `tests/e2e/helpers/api.ts` (`uniqueEmail()`, `TEST_PASSWORD` from `process.env.E2E_TEST_PASSWORD` with safe local fallback).
- Synthetic identities created per test run (`cand_e2e_*`, `rec_e2e_*`, `canda_*`, `candb_*`, `reca_*`) against the local Docker Compose `hirelens` MongoDB instance only.
