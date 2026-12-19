# Phase 2 Architecture — HireLens

**Date:** 2026-12-19

- **Frontend (`frontend/`):** React 18 + TypeScript + Vite + React Router v6 + TanStack Query v5. Proxies `/api/*` to `http://localhost:5000` in development.
- **Backend (`src/`):** Node.js + Express 5 modular monolith with MongoDB (Mongoose 9), Redis (`ioredis`), JWT (`jti` revocation), and Cloudinary (`authenticated` resume storage).
- **Domain Modules:** `auth`, `candidates`, `companies`, `jobs`, `applications`, `interviews`, `notifications`, `admin`, `audit`.
