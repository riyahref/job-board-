# Phase 2 Implementation Plan — HireLens Full-Stack Recruitment Product

**Date:** 2026-12-19  
**Product:** HireLens — AI-Powered Recruitment & Talent Intelligence Platform  
**Tagline:** Intelligent Hiring. Better Career Decisions.

---

## 1. Existing Architecture Assessment
- **Backend (`src/`):** Express 5 + Mongoose 9 + ioredis + JWT (`jti` Redis revocation) + Cloudinary (`authenticated` resume storage) + Redis-backed rate limiting (`express-rate-limit` + `RedisRateLimitStore`).
- **Existing Models:** `User` (`admin`, `company`, `candidate`), `Company` (soft-delete, `isVerified`), `Job` (`active`, `closed`, `draft`, `totalApplications`), `Application` (`pending`, `reviewed`, `accepted`, `rejected`, `companyNotes`).
- **Outstanding Phase 1.1 Infrastructure Risks (Carried Forward):**
  - `VER-03`: Live multi-instance Redis rate-limiting verification pending staging.
  - `DEV-01`: Docker build and runtime validation pending running Docker daemon.

---

## 2. Backend Changes (Incremental Modular Monolith Extensions)
1. **User / Candidate Profile & Resume Management:**
   - Extend `User` model backward-compatibly: `phone`, `location`, `headline`, `education` (array), `experience` (array), `links` (`portfolio`, `linkedin`, `github`), `resumes` (array of `{ _id, filename, url, publicId, isDefault, uploadedAt }`, bounded).
   - Add `/api/v1/candidates/*` (`GET/PATCH /profile`, `GET/POST/DELETE /resumes`, `PATCH /resumes/:resumeId/default`) with PDF magic-byte validation and private Cloudinary storage.
   - Support applying to a job using either an uploaded PDF or a saved `resumeId` owned by the candidate.
2. **Application Lifecycle & Status History:**
   - Extend `Application` model: `status` enum (`pending`, `reviewed`, `shortlisted`, `interview_scheduled`, `accepted`, `rejected`, `withdrawn` — backward-compatible with existing values), `statusHistory` (array of `{ status, changedBy, note, changedAt }`), `notes` (array of `{ author, text, createdAt }`, `select: false`).
   - Add `POST /api/v1/applications/:id/notes` (`company`, `admin`), `PATCH /api/v1/applications/:id/withdraw` (or `DELETE /:id/withdraw`).
3. **Job Lifecycle:**
   - Extend `Job.status` enum to include `paused` (`active`, `paused`, `closed`, `draft`) and `isModerated` / `moderationReason` for admin moderation.
   - Add `city`, `isRemote`, `skills`, `sort` validation on `GET /api/v1/jobs`.
4. **Interview Scheduling Foundation:**
   - New `Interview` model (`application`, `job`, `company`, `candidate`, `scheduledBy`, `scheduledAt`, `timezone`, `type`, `locationOrLink`, `participants`, `status`: `scheduled` | `rescheduled` | `cancelled` | `completed`).
   - New `/api/v1/interviews/*` (`GET /`, `POST /`, `PATCH /:id`, `PATCH /:id/cancel`).
5. **Persistent Notification Center:**
   - New `Notification` model (`user`, `type`, `title`, `message`, `metadata`, `isRead`, `readAt`, `dedupeKey`).
   - New `/api/v1/notifications/*` (`GET /`, `PATCH /:id/read`, `PATCH /read-all`).
6. **Administrator & Audit Events:**
   - New `AuditEvent` model (`actor`, `action`, `targetType`, `targetId`, `metadata`, `createdAt`).
   - New `/api/v1/admin/*` (`GET /overview`, `GET /users`, `PATCH /users/:id/status`, `GET /companies`, `PATCH /companies/:id/reject`, `GET /jobs`, `PATCH /jobs/:id/moderate`, `GET /audit-events`).
7. **CORS & Auth Compatibility:**
   - Preserve Bearer JWT (`Authorization: Bearer <token>`) and existing `protect` + Redis revocation. Configure CORS `CLIENT_URL` (supporting `http://localhost:5173` in dev).

---

## 3. Frontend Architecture (`frontend/`)
- **Stack:** React 18 + TypeScript + Vite + React Router v6 + TanStack Query v5 + Zod/React Hook Form (or clean typed validation).
- **Structure:** `app/` (`router`, `providers`, `layouts`), `components/` (`ui`, `common`, `forms`, `feedback`), `features/` (`auth`, `candidate`, `recruiter`, `admin`, `jobs`, `applications`, `interviews`, `notifications`), `services/api/`, `types/`, `styles/` (CSS design tokens, responsive layout).
- **Security:** Roles derived from `GET /api/v1/auth/me`; client route guards are UX only; backend enforces all RBAC and object-level ownership.

---

## 4. Testing Strategy & Acceptance Criteria
- **Backend:** Jest + Supertest tests covering candidate profile/resume privacy, cross-company application isolation, recruiter notes privacy, interview authorization, notification ownership, admin verification/moderation, and audit events.
- **Frontend:** Vitest + React Testing Library tests for auth forms, protected routes, job search/apply, recruiter pipeline, and admin verification + `tsc --noEmit` + `vite build`.
- **Gate:** All critical candidate, recruiter, and admin journeys work end-to-end against real backend APIs; Phase 1 security controls remain intact.
