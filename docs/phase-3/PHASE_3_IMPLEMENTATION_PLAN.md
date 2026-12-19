# Phase 3 Implementation Plan — HireLens

**Date:** 2026-12-19

1. **Phase 3.1–3.5 (`ai-service/`):**
   - Create FastAPI app (`app/main.py`) with `/health`, `/ready`, `X-Internal-Secret` auth, `X-Correlation-Id` middleware, Pydantic schemas, structured logging (redacting raw resume text), `LLMProvider` abstraction + deterministic non-LLM extractor/parser/matcher, PDF (`pypdf`) + DOCX (`python-docx`) extraction with magic-byte validation (`%PDF-` / `PK\x03\x04` ZIP), prompt-injection sanitization, and explainable deterministic scoring.
   - Add pytest suite (`ai-service/app/tests/test_ai_service.py`).
2. **Phase 3.6–3.7 (`src/`):**
   - Install `bullmq` in root `package.json`.
   - Add Mongoose models: `ResumeAnalysis`, `JobAnalysis`, `JobMatch`, `AIProcessingJob`.
   - Add `src/queues/aiQueue.js` (BullMQ queue + worker with bounded retries, exponential backoff, idempotency keys, state machine `PENDING -> QUEUED -> PROCESSING -> COMPLETED/FAILED/RETRYING/CANCELLED`, and `src/services/aiClient.js` calling FastAPI with `X-Internal-Secret` and timeouts).
   - Add `src/controllers/aiController.js` and `src/routes/aiRoutes.js` (`/api/v1/ai/*`) with strict candidate/recruiter/admin authorization and audit events.
3. **Phase 3.8 (`frontend/`):**
   - Add AI Resume Analysis panel in `CandidateResumesPage` (status, extracted skills, retry/error states) and AI Match / Skill-Gap cards in `JobDetailPage` and `RecruiterApplicantsPage` (with explicit decision-support disclaimer).
4. **Phase 3.9–3.10:**
   - Update `docker-compose.yml` to include `ai-service` on internal network.
   - Run pytest, backend Jest, ESLint, frontend typecheck/build/Vitest, and write all Phase 3 docs.
