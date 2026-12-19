# DevOps & Deployment Assessment — HireLens (`job-board-api`)

**Date:** 2026-12-18

---

## 1. Current State (VERIFIED)

- **Dockerfile:** Uses `node:20-alpine`, runs `npm install --production` (ignores `package-lock.json` reproducibility), runs as `root`, lacks `HEALTHCHECK`.
- **Docker Compose (`docker-compose.yml`):** Defines `api` and `redis` (`redis:alpine`). Does not include MongoDB. `api` mounts `./logs:/app/logs`.
- **CI/CD (`.github/workflows/deploy.yml`):**
  - `test` job: `npm install`, `node --check server.js`, `node -e "require('./src/app')"`.
  - `deploy` job: `railway up --service job-board-` on push to `main`.
  - **Missing:** Linting, unit/integration tests, security scanning, Docker build/smoke test, staging environment, post-deploy health check.
- **Graceful Shutdown (`server.js:38-41`):** Closes HTTP server on `SIGTERM`, but does not close MongoDB or Redis connections.
- **Logging (`logger.js`):** Winston logs to console and `logs/` files (`error.log`, `combined.log`, `exceptions.log`).

---

## 2. Proposed HireLens CI/CD Pipeline (Target for Phase 6)

1. `npm ci` (reproducible dependency installation)
2. Linting (`npm run lint` once ESLint flat config is added)
3. Type & syntax checks
4. Unit tests
5. Integration tests (with MongoDB & Redis service containers)
6. Security scanning (`npm audit`, container scan)
7. Docker image build
8. Container smoke test (`/health` check)
9. Staging deployment
10. Post-deployment health checks
