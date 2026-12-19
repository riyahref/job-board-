# Distributed Rate Limiting — Phase 1.1 (`VER-03`)

**Date:** 2026-12-19  
**Status:** **PARTIALLY_VERIFIED**

- **Implementation:** `src/middleware/rateLimiter.js` now uses `RedisRateLimitStore` backed by `ioredis` (`incr`, `pexpire`, `pttl`, `decr`, `del`) with prefixes `rl:api:` and `rl:auth:` (15-minute window). `authLimiter` sets `passOnStoreError: false` so auth endpoints fail closed if Redis is unavailable.
- **Test Evidence:** `tests/integration/api.test.js` verified `authLimiter` returns `429` when `redis.incr` exceeds the limit (11 > 10).
- **Limitation:** Multi-instance distributed behavior was tested against mocked `ioredis`, not a live Redis server.
