# Phase 3 Data Model Changes, Security & Privacy

- **Models Added:** `ResumeAnalysis` (`{ userId, resumeId, parserVersion }` unique), `JobAnalysis` (`{ jobId, jobContentHash, parserVersion }` unique), `JobMatch` (`{ candidateId, resumeId, jobId, scoreVersion }` unique), `AIProcessingJob` (`idempotencyKey` unique).
- **Security & Privacy:** Untrusted resume/job text sanitized against prompt injection; raw resume text not logged; `ai-service` internal-only with `X-Internal-Secret`; strict candidate/recruiter/admin isolation enforced in `aiController.js`.
