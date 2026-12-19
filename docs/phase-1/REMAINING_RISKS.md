# Remaining Risks — Phase 1

**Date:** 2026-12-18

1. **Live Infrastructure Verification:** Tests use mocked Mongoose/Redis; live MongoDB and Redis connectivity must be verified in staging.
2. **Distributed Rate Limiting:** `express-rate-limit` still uses the default in-memory store until `rate-limit-redis` is added and configured against live Redis.
3. **ESLint Warnings:** 2 `no-unused-vars` warnings remain (`sendApplicationConfirmation` in `applicationController.js`, `createApplicationSchema` in `applicationRoutes.js`).
