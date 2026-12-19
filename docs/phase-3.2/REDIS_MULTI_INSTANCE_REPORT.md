# Redis Multi-Instance Rate Limiting Report (`VER-03`) — Phase 3.2

**Date:** 2026-12-19  
**Status:** **VERIFIED**

- Ran two independent API containers (`hirelens-api` on `:5000` and `hirelens-api-2` on `:5001`) connected to the same `hirelens-redis` instance.
- Sent 11 alternating `POST /api/v1/auth/login` requests (`X-Forwarded-For: 203.0.113.55`):
  - Requests 1–10 alternated across ports `5000` and `5001`: `401`, `RateLimit-Remaining` decremented `9 -> 0`.
  - Request 11 on port `5000`: **`429 Too Many Requests`**, `RateLimit-Remaining: 0`.
- `VER-03` is **VERIFIED_FIXED**.
