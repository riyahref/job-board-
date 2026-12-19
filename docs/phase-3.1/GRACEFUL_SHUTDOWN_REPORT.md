# Graceful Shutdown Report — Phase 3.1

**Date:** 2026-12-19  
**Status:** **VERIFIED**

- `docker compose restart api ai-service` sent `SIGTERM` to `hirelens-api`.
- Observed logs:
  - `SIGTERM received. Shutting down gracefully...`
  - `MongoDB disconnected`
  - `Process terminated.`
- Both `api` and `ai-service` restarted cleanly.
