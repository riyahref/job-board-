# Phase 3 Test Strategy

- **Python (`ai-service`):** `pytest` via FastAPI `TestClient` covering `/health`, `/ready`, `X-Internal-Secret` 401, corrupted PDF rejection, DOCX extraction + prompt-injection sanitization, and deterministic job parsing & matching.
- **Node.js (`tests/`):** Jest + Supertest covering Phase 1/2/3 security, RBAC, BullMQ queue idempotency, and cross-company/cross-candidate isolation.
- **Frontend (`frontend/`):** `tsc --noEmit`, `vite build`, and Vitest + React Testing Library.
