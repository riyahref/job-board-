# CI Security Improvements — Phase 3.3

**Date:** 2026-12-19

- Added `npm audit --omit=dev --audit-level=critical` to `.github/workflows/deploy.yml` before test execution and deployment so critical production dependency advisories block CI/CD.
