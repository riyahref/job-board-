# DevOps Hardening Report — Phase 1

**Date:** 2026-12-18

- **Dockerfile:** Updated to `npm ci --omit=dev`, non-root `USER node`, and `/health` `HEALTHCHECK`.
- **Graceful Shutdown (`server.js`, `cronJobs.js`):** `SIGTERM` and `SIGINT` now stop cron jobs, close the HTTP server, close `mongoose.connection`, and call `redis.quit()`.
- **Environment (`.env.example`):** Documented `CLIENT_URL`, `EMAIL_FROM`, `REDIS_URL`, `REDIS_PASSWORD`, and `REDIS_TLS_REJECT_UNAUTHORIZED`.
- **CI/CD (`.github/workflows/deploy.yml`):** Updated to `npm ci`, `npm run lint`, and `npm test` before syntax check and deployment.
