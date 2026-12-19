# Docker Build & Runtime Report — Phase 3.3

**Date:** 2026-12-19

- `docker compose build --no-cache`: Exit code `0` (`1m 10s`).
- `docker compose up -d`: All 5 containers (`hirelens-mongo`, `hirelens-redis`, `hirelens-ai-service`, `hirelens-api`, `hirelens-frontend`) healthy.
- `GET http://127.0.0.1:5000/api/health` → `200`.
- `GET http://127.0.0.1:5000/api/readyz` → `200` (`mongodb: ready`, `redis: ready`).
- `GET http://127.0.0.1:3000/api/readyz` → `200` (`mongodb: ready`, `redis: ready`).
