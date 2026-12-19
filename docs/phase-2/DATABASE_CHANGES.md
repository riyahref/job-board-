# Database Changes — Phase 2

**Date:** 2026-12-19  
All changes are backward-compatible Mongoose schema extensions and new collections:

- **`User` (`src/models/User.js`):** Added `headline`, `phone`, `location`, `links`, `education`, `experience`, `resumes` (`publicId` has `select: false`).
- **`Company` (`src/models/Company.js`):** Added `verificationStatus` (`pending`, `approved`, `rejected`), `verificationReason`, `verifiedAt`.
- **`Job` (`src/models/Job.js`):** Added `paused` to `status` enum, `isModerated`, `moderationReason`.
- **`Application` (`src/models/Application.js`):** Expanded `status` enum (`shortlisted`, `interview_scheduled`, `withdrawn`), added `statusHistory`, added `notes` (`select: false`).
- **New Models:** `Interview` (`src/models/Interview.js`), `Notification` (`src/models/Notification.js`), `AuditEvent` (`src/models/AuditEvent.js`).
