# Baseline Security Assessment — Phase 3.3

**Date:** 2026-12-19  
**Docker Engine:** `29.6.1`, **Docker Compose:** `v5.1.4`, **Docker Scout:** `v1.21.0`

## Current Image & Dependency Posture
1. **Backend (`job-board-api-api:latest`):** `node:20-alpine` (9C, 78H, 55M, 8L, 3?). `npm audit --omit=dev` shows 11 vulnerabilities (3 critical: `mongodb`/`mongoose`, `proxy-addr`; 7 high: `body-parser`, `cloudinary`, `ip-address`, `joi`, `multer`, `nodemailer`; 1 moderate: `morgan`). Also `multer-storage-cloudinary` is unused in `src/`.
2. **AI Service (`job-board-api-ai-service:latest`):** `python:3.12-slim` (2C, 3H, 12M, 28L, 1?).
3. **Frontend (`job-board-api-frontend:latest`):** `nginx:1.27-alpine` (18C, 69H, 83M, 26L, 3?). `npm audit --omit=dev` shows 2 vulnerabilities (`react-router` / `react-router-dom`).
