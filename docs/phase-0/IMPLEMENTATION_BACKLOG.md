# Implementation Backlog — HireLens

**Date:** 2026-12-18  
**Reference:** `HireLens_Implementation_Plan.md`

---

## Phase 1 — Backend Production Foundation (Critical Path)
1. **Fix P0 Bugs & Security:** Remove duplicate `applyToJob`, fix `getApplication` ownership, fix `logout` double response + Redis JWT blacklist, secure resume uploads (magic bytes + private storage), cascade/soft-delete on company/job deletion.
2. **Fix P1 Reliability & Privacy:** Remove `user.email` from public company responses, fix `isVerified` admin endpoint, invalidate Redis cache on job mutations (using `SCAN`), escape `city` regex, HTML-escape email templates, enable Redis TLS verification, configure `trust proxy` + Redis rate-limit store, graceful DB/Redis shutdown.
3. **Tooling & Tests:** Add `eslint.config.js`, add Jest + Supertest unit/integration tests, update `.env.example`.

## Phase 2 — Full-Stack Recruitment Product
- Build React + TypeScript frontend (candidate, recruiter, admin dashboards), pagination/filtering UI, application tracking.

## Phase 3 — AI Resume Intelligence
- Stand up Python + FastAPI AI service + BullMQ worker integration for async resume parsing and structured skill/experience extraction.

## Phase 4 — Semantic Matching
- Introduce Qdrant vector database, embeddings pipeline, explainable resume-to-job matching, and skill-gap analysis.

## Phase 5 — Advanced GenAI
- Recruiter assistant, interview preparation generator, and intelligent candidate insights.

## Phase 6 — Production DevOps
- Full CI/CD pipeline (lint, test, security scan, Docker build/smoke test, staging deploy), OpenTelemetry + Sentry, backups, and rollback.

## Phase 7 — Advanced Differentiators
- Recruitment analytics, fraud/spam detection, and workflow optimization.
