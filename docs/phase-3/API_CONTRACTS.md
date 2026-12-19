# Phase 3 API Contracts & Data Model Changes

## API Endpoints (`/api/v1/ai/*`)
- `POST /api/v1/ai/resumes/:resumeId/process` (`candidate`) — Queue async resume parsing (202)
- `GET /api/v1/ai/resumes/:resumeId/status` (`candidate`) — Poll processing status
- `GET /api/v1/ai/resumes/:resumeId/analysis` (`candidate`) — Retrieve parsed resume analysis
- `POST /api/v1/ai/jobs/:jobId/analyze` (`company`, `admin`) — Queue job description analysis
- `GET /api/v1/ai/jobs/:jobId/analysis` (Authenticated) — Retrieve job analysis
- `POST /api/v1/ai/matches` (`candidate`, `company`, `admin`) — Request compatibility evaluation
- `GET /api/v1/ai/matches/:matchId` (Authorized) — Retrieve match evaluation
- `GET /api/v1/ai/applications/:applicationId/match` (Authorized) — Retrieve application match

## New MongoDB Models
- `ResumeAnalysis`, `JobAnalysis`, `JobMatch`, `AIProcessingJob` (`src/models/`).
