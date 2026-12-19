# Architecture Assessment — HireLens

**Date:** 2026-12-18

---

## 1. Current vs. Target Architecture

The existing `job-board-api` is a Node.js + Express 5 modular monolith backed by MongoDB, Redis, and Cloudinary.

- **Retain & Harden:** Express 5 routing/middleware structure, Mongoose models (`User`, `Company`, `Job`, `Application`), `ioredis` client, Winston logging, Joi validation.
- **Refactor:** `applicationController.js` (remove duplicate, fix ownership, add transactions), `companyController.js` (privacy, verification, deletion), `cache.js` (`SCAN` + mutation invalidation), `rateLimiter.js` (Redis store), `upload.js` (private storage + magic bytes).
- **Introduce Incrementally:**
  - **Phase 1:** BullMQ (Redis-backed async jobs for emails/cleanup), Jest + Supertest.
  - **Phase 2:** React + TypeScript frontend.
  - **Phase 3:** Python + FastAPI AI service (resume parsing, structured extraction).
  - **Phase 4:** Qdrant vector database (semantic matching).
  - **Phase 6:** OpenTelemetry + Sentry observability.

This keeps the core backend as a modular monolith and introduces the Python AI service only when AI/document workloads justify it.
