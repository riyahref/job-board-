# Inter-Service Communication Report — Phase 3.1

**Date:** 2026-12-19  
**Status:** **VERIFIED**

- `hirelens-api` -> `http://ai-service:8000/api/v1/jobs/parse`:
  - Without `X-Internal-Secret`: `401`
  - With valid `X-Internal-Secret`: `200`
- BullMQ `JOB_ANALYZE` job queued by `POST /api/v1/ai/jobs/6b26583d8950011e991cd815/analyze` (`202`), consumed by `hirelens-api` worker, processed by `hirelens-ai-service`, and persisted to `hirelens-mongo` (`analysisStatus: "COMPLETED"`).
