# API Contracts — Phase 2

**Date:** 2026-12-19

| Domain | Method & Path | Auth / Role | Purpose |
|---|---|---|---|
| Candidate | `GET/PATCH /api/v1/candidates/profile` | `candidate` | View/update candidate profile (allowlisted fields) |
| Candidate | `GET/POST /api/v1/candidates/resumes` | `candidate` | List or upload PDF resume (magic-byte checked) |
| Candidate | `PATCH /api/v1/candidates/resumes/:resumeId/default` | `candidate` | Set default resume |
| Candidate | `DELETE /api/v1/candidates/resumes/:resumeId` | `candidate` | Delete saved resume |
| Candidate | `GET /api/v1/candidates/resumes/:resumeId/download` | `candidate` | Get signed private resume URL |
| Application | `POST /api/v1/applications/:id/notes` | `company`, `admin` | Add private recruiter note |
| Interview | `GET /api/v1/interviews` | Authenticated | List candidate's or company's interviews |
| Interview | `POST /api/v1/interviews` | `company`, `admin` | Schedule interview |
| Interview | `PATCH /api/v1/interviews/:id` | `company`, `admin` | Reschedule/update interview |
| Interview | `PATCH /api/v1/interviews/:id/cancel` | `company`, `admin` | Cancel interview |
| Notification | `GET /api/v1/notifications` | Authenticated | Paginated notifications + unread count |
| Notification | `PATCH /api/v1/notifications/:id/read` | Authenticated | Mark notification read |
| Notification | `PATCH /api/v1/notifications/read-all` | Authenticated | Mark all notifications read |
| Admin | `GET /api/v1/admin/overview` | `admin` | Platform operational counts |
| Admin | `GET /api/v1/admin/users` | `admin` | Paginated user listing |
| Admin | `PATCH /api/v1/admin/users/:id/status` | `admin` | Activate/deactivate user |
| Admin | `GET /api/v1/admin/companies` | `admin` | Admin company queue |
| Admin | `PATCH /api/v1/admin/companies/:id/reject` | `admin` | Reject company verification |
| Admin | `GET /api/v1/admin/jobs` | `admin` | Admin job listing |
| Admin | `PATCH /api/v1/admin/jobs/:id/moderate` | `admin` | Pause/close/activate job |
| Admin | `GET /api/v1/admin/audit-events` | `admin` | Audit event viewer |
