# API & Security Runtime Report — Phase 1.1

**Date:** 2026-12-19

- **Command:** `npm test` (`jest --runInBand`)
- **Result:** **12/12 tests passed** across 2 suites (`tests/unit/security.test.js`, `tests/integration/api.test.js`).
- **Verified Runtime Flows:** `/health` (200), `logout` single 200 + Redis `setex`, revoked JWT (401), `getApplication` company ownership (200 owner / 403 other), `verifyCompany` RBAC (403 candidate / 200 admin), `getAllCompanies` email redaction, spoofed PDF magic bytes (400), Redis fail-closed `protect` (503), missing `jti` (401), `authLimiter` (429).
