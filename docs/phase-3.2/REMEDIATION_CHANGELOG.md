# Remediation Changelog — Phase 3.2

**Date:** 2026-12-19

1. **Defect `P3.2-BUG-01` (Fixed):** `frontend/src/features/recruiter/RecruiterPages.tsx` (`RecruiterCompanyPage`) sent `location: { city: "" }` when `city` was empty, failing backend Joi `Joi.string().trim().optional()` validation. Fixed to omit `location` when `city.trim()` is empty.
2. **Tooling Config:** Added `tests/e2e/**` ignore in `eslint.config.js` and `--testPathIgnorePatterns=tests/e2e` in `package.json` `"test"` script.
3. **E2E Infrastructure:** Added `@playwright/test` and `tests/e2e/` suite.
