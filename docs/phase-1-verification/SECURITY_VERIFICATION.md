# Security Verification — Phase 1

**Date:** 2026-12-19

| Area | Status | Evidence |
|---|---|---|
| Duplicate `applyToJob` removed | **PARTIALLY VERIFIED** | Static inspection of `src/controllers/applicationController.js` confirms single `applyToJob`; runtime execution not verified. |
| `getApplication` ownership | **PARTIALLY VERIFIED** | `company` populated with `user` and compared to `req.user.userId`; runtime IDOR tests not executed. |
| JWT `jti` & `logout` revocation | **PARTIALLY VERIFIED** | `jti` added in `src/utils/jwt.js`; `logout` sends single response and stores `revoked:jti:<jti>` in Redis. **Note:** `src/middleware/auth.js` fails open if Redis is not `ready`. |
| Resume upload security | **PARTIALLY VERIFIED** | `memoryStorage()`, `%PDF-` magic-byte check, UUID `public_id`, Cloudinary `type: 'authenticated'`, and `GET /:id/resume` implemented; runtime upload/download not executed. |
| Company verification (`PATCH /:id/verify`) | **PARTIALLY VERIFIED** | Route registered with `authorize('admin')` in `src/routes/companyRoutes.js`; runtime RBAC not executed. |
| Email HTML escaping | **PARTIALLY VERIFIED** | `escapeHtml()` applied in `src/utils/email.js`; runtime email rendering not executed. |
| Redis TLS verification | **VERIFIED** | `src/config/redis.js` defaults `rejectUnauthorized` to `true` (`!== 'false'`). |
| Rate limiting | **NOT VERIFIED / LIMITATION** | `src/middleware/rateLimiter.js` still uses in-memory store (not distributed across instances). |
