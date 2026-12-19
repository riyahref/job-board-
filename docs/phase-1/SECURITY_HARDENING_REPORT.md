# Security Hardening Report — Phase 1

**Date:** 2026-12-18

- **Authentication & Session:** JWTs now include `jti`; `logout` revokes tokens in Redis; `protect` rejects revoked tokens with `401`.
- **Authorization:** `getApplication` and `getApplicationResume` enforce candidate/company-owner/admin checks; `PATCH /api/v1/companies/:id/verify` is restricted to `admin`.
- **Data Privacy:** Removed `user.email` from public `Company` responses (`getAllCompanies`, `getCompany`).
- **Upload Security:** Enforced `%PDF-` magic-byte validation, 5MB limit, unpredictable UUID keys, and Cloudinary `authenticated` storage.
- **Injection & DoS:** Escaped `city` regex in `getAllJobs`; HTML-escaped dynamic values in `email.js`; enabled Redis TLS `rejectUnauthorized: true` by default; configured `app.set('trust proxy', 1)`.
