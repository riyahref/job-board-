# Test Strategy — Phase 2

**Date:** 2026-12-19

- **Backend:** ESLint (`npm run lint`) + Jest & Supertest (`npm test`, 3 suites: `security.test.js`, `api.test.js`, `phase2.test.js`).
- **Frontend:** TypeScript (`npm run typecheck`), Vite production build (`npm run build`), Vitest + React Testing Library (`npm test`).
- **Isolation:** Backend tests mock Mongoose models and `ioredis`; frontend tests mock `fetch`.
