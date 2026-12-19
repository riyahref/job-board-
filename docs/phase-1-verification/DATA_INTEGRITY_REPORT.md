# Data Integrity Report — Phase 1

**Date:** 2026-12-19

- **Redis `SCAN` & Cache Invalidation:** **PARTIALLY VERIFIED** — `src/middleware/cache.js` uses `redis.scanStream` instead of `redis.keys()`; `jobController.js` invalidates `cache:/api/v1/jobs*` on create/update/delete. Runtime execution not verified.
- **Company Soft Deletion:** **PARTIALLY VERIFIED** — `src/models/Company.js` adds `isDeleted`/`deletedAt`; `deleteCompany` is idempotent and cascade-closes `Job`s while preserving `Application`s.
- **Remaining Consistency Limitation:** `Application.create` + `Job.findByIdAndUpdate($inc)` in `applyToJob` and `deleteCompany` + `Job.updateMany` are not wrapped in MongoDB multi-document transactions (requires replica set topology).
