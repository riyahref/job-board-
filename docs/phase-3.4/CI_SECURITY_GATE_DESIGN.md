# CI Security Gate Design — Phase 3.4

**Date:** 2026-12-19

## Implemented in `.github/workflows/deploy.yml`
- Least-privilege `permissions: { contents: read }`.
- Aligned CI Node.js runtime to `22` (matching `Dockerfile` `node:22-alpine`).
- `npm ci` (lockfile-enforced install).
- `npm run lint` (0 errors, 0 warnings).
- `npm audit --omit=dev --audit-level=critical` (blocks critical production npm vulnerabilities).
- `docker compose config --quiet` (validates Compose YAML before tests).
- `npm test` (full Jest/Supertest suite).

## Recommended Policy for Future Phases
- Critical: block CI unless explicit time-limited exception exists.
- High: block newly introduced findings; track deferred major upgrades with review dates.
- Add container scan (`docker scout` / `trivy`) job on PRs and weekly schedule once registry auth is configured in GitHub Secrets.
