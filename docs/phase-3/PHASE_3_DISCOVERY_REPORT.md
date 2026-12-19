# Phase 3 Discovery Report — HireLens

**Date:** 2026-12-19  
**Branch:** `main`  
**Python:** `3.14.2` / `pip 25.3`  
**Node.js:** `v24.13.0` / `npm 11.6.2`

---

## 1. Existing Reusable Infrastructure
- **Node.js Core (`src/`):** Express 5 modular monolith with Mongoose 9, `ioredis`, JWT (`jti` Redis fail-closed revocation), `RedisRateLimitStore`, Cloudinary `authenticated` resume storage (`upload.js`), `AuditEvent` (`utils/audit.js`), and `Notification` (`utils/notify.js`).
- **Frontend (`frontend/`):** React 18 + TypeScript + Vite + TanStack Query v5 (`CandidateResumesPage`, `JobsPages`, `RecruiterApplicantsPage`).
- **Missing Infrastructure:**
  - No `ai-service/` Python FastAPI service exists yet.
  - `bullmq` is not yet installed in root `package.json`.
  - No AI analysis models (`ResumeAnalysis`, `JobAnalysis`, `JobMatch`, `AIProcessingJob`) exist yet.
