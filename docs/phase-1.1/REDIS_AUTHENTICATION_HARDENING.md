# Redis Authentication Hardening — Phase 1.1 (`VER-02`)

**Date:** 2026-12-19  
**Status:** **VERIFIED_FIXED**

- **Root Cause:** `src/middleware/auth.js` previously skipped the Redis revocation check when `redis.status !== 'ready'` and logged a warning on lookup errors, failing open.
- **Fix:** `protect` now requires `decoded.jti` (401 if missing), checks `redis.status === 'ready'` (503 if unavailable), and returns 503 on `redis.get()` errors.
- **Test Evidence:** `tests/integration/api.test.js` verified:
  - Revoked token rejected with `401`.
  - Redis not ready (`reconnecting`) fails closed with `503`.
  - Redis lookup error (`Redis timeout`) fails closed with `503`.
  - Missing `jti` rejected with `401`.
