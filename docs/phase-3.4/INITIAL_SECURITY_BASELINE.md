# Initial Security Baseline — Phase 3.4

**Date:** 2026-12-19  
**Scanner:** `docker scout` (`v1.21.0`)

## 1. Current Images & Digests

| Image | Digest | Critical | High | Medium | Low | Unknown |
|---|---|---:|---:|---:|---:|---:|
| `job-board-api-api:latest` (`node:22-alpine`) | `sha256:7aa8fd328dea892a30c5e17564f80cac60ac75c57ca682c213a929891f1577b4` | 1 | 37 | 26 | 1 | 0 |
| `job-board-api-ai-service:latest` (`python:3.12-alpine`) | `sha256:e70cafa916ddc9f64905b00bb5dc445039770530c6e07719ac62454524589f13` | 0 | 1 | 1 | 1 | 0 |
| `job-board-api-frontend:latest` (`nginx:1-alpine-slim`) | `sha256:5db23cabc63c531978ce1527fd6860a54ddc982e518d39c7eee24a660d19de04` | 1 | 3 | 1 | 0 | 3 |

## 2. Exact Critical & AI-High Findings

| Image | CVE | Severity | Package | Installed | Fixed | Origin & Reachability | Remediation Plan |
|---|---|---|---|---|---|---|---|
| `job-board-api-api` | `CVE-2026-137199` | Critical | `cross-spawn` (bundled inside global `npm`) | `7.0.6` | `7.1.0` | Base image (`node:22-alpine` global `npm`). **Windows-only** command escaping; Linux container not affected and `npm` is unused at runtime. | Remove global `npm`/`npx`/`corepack` from final runtime layer after `npm ci --omit=dev`. |
| `job-board-api-frontend` | `CVE-2026-4738` | Critical | `zlib` (apk) | `1.3.2-r1` | `1.4-r0` | Base image (`nginx:1-alpine-slim`, Alpine 3.24). Runtime OS library. | Run `apk upgrade --no-cache` in `frontend/Dockerfile`. |
| `job-board-api-ai-service` | `setuptools` advisory | High | `setuptools` (pip) | `<78.1.1` | `78.1.1` | Build/packaging library present in runtime image. | Upgrade `setuptools>=78.1.1` (or verify removal if unused at runtime). |

## 3. Additional Code Finding Identified During Audit
- `src/utils/email.js`: `sendStatusUpdateEmail` (lines 108–142) interpolates `candidateName`, `jobTitle`, `companyName`, and `newStatus` into HTML without calling `escapeHtml()`.

## 4. Planned Remediations (In Order)
1. **Backend `Dockerfile`:** Remove unused global `npm`/`npx`/`corepack` after `npm ci --omit=dev` and run `apk upgrade --no-cache`.
2. **AI Service `ai-service/Dockerfile`:** Upgrade `setuptools>=78.1.1` and `apk upgrade --no-cache`.
3. **Frontend `frontend/Dockerfile`:** Run `apk upgrade --no-cache` to pull patched `zlib` (`1.4-r0`) if available in Alpine 3.24.
4. **Backend `src/utils/email.js`:** Apply `escapeHtml()` to all interpolated fields in `sendStatusUpdateEmail`.
5. **CI (`.github/workflows/deploy.yml`):** Add least-privilege `permissions`, Python `pip check`, frontend `npm audit --omit=dev --audit-level=critical`, and Compose config validation.
6. **Rebuild, Rescan, & Verify:** Rebuild all 3 images, run fresh `docker scout` scans, run full backend/AI/frontend/Playwright suites.
