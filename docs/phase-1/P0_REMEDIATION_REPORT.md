# P0 Remediation Report — Phase 1

**Date:** 2026-12-18

| Finding ID | Issue | Status | Implementation Details |
|---|---|---|---|
| AUD-01 | Duplicate `applyToJob` controller | **VERIFIED_FIXED** | Removed first `exports.applyToJob` definition in `src/controllers/applicationController.js`; consolidated single handler with PDF magic-byte validation and private storage. |
| AUD-02 | Broken `getApplication` company ownership | **VERIFIED_FIXED** | Populated `company` with `user` and compared `application.company.user.toString() === req.user.userId` in `src/controllers/applicationController.js`. |
| AUD-07 | `logout` double response & no JWT revocation | **VERIFIED_FIXED** | Removed duplicate `sendSuccess` call; added `jti` (`crypto.randomUUID()`) to `signToken` in `src/utils/jwt.js`; `logout` stores `revoked:jti:<jti>` in Redis with remaining TTL; `protect` checks Redis blacklist. |
| AUD-16 | Spoofable & public resume uploads | **VERIFIED_FIXED** | Switched `src/middleware/upload.js` to `memoryStorage()`, added `%PDF-` magic-byte validation, `crypto.randomUUID()` public IDs, Cloudinary `type: 'authenticated'`, cleanup on failure, and authorized `GET /api/v1/applications/:id/resume`. |
| AUD-18 | Orphaned records on company deletion | **VERIFIED_FIXED** | Added `isDeleted`/`deletedAt` to `src/models/Company.js`; `deleteCompany` performs idempotent soft-delete and cascade-closes company `Job`s while preserving historical `Application`s. |
