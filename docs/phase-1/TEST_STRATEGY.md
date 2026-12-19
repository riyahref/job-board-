# Test Strategy — Phase 1

**Date:** 2026-12-18

- **Linter:** ESLint 10 flat config (`eslint.config.js`) enforcing `no-undef`, `eqeqeq`, `no-dupe-keys`, and `no-unused-vars` warnings.
- **Unit Tests (`tests/unit/security.test.js`):** Validates JWT `jti` uniqueness and PDF `%PDF-` magic-byte verification.
- **Integration Tests (`tests/integration/api.test.js`):** Uses Supertest against `src/app` with mocked Mongoose models and Redis client to verify `/health`, `logout` + Redis revocation, `getApplication` ownership, `verifyCompany` RBAC, `getAllCompanies` email redaction, and spoofed PDF rejection.
- **Limitation:** Mocked DB/Redis tests verify controller/middleware logic without requiring live MongoDB/Redis instances; live infrastructure integration tests remain for staging/CI service containers.
