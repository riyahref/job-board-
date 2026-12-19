# Repository Inventory

Root `C:\job-board-api`, branch `main`, HEAD `13a38b9`, in step with `origin/main` at the time of inspection (2026-12-19).

**Everything built in Phases 1–3.4 is uncommitted.** Git holds only the original job-board API (5 commits). 28 tracked files are modified and `frontend/`, `ai-service/`, `docs/`, `tests/`, `src/queues/`, `src/services/` and 22 other paths are untracked. A `git clean` or a lost disk would destroy the product. `origin/main` also auto-deploys to Railway, so pushing is a deployment.

## Structure (as found, before Phase 4)

| Path | Contents |
|---|---|
| `server.js`, `src/app.js` | Process lifecycle; Express 5 app and route mounting |
| `src/controllers`, `src/routes` | auth, companies, jobs, applications, candidates, interviews, notifications, admin, ai |
| `src/models` | User, Company, Job, Application, Interview, Notification, AuditEvent, ResumeAnalysis, JobAnalysis, JobMatch, AIProcessingJob |
| `src/middleware` | auth, authorize, cache, rateLimiter, upload, validate, errorHandler |
| `src/queues/aiQueue.js`, `src/services/aiClient.js` | BullMQ queue and worker; HTTP client for the AI service |
| `ai-service/app` | FastAPI: extraction, parsing, matching, schemas, internal auth, tests |
| `frontend/src` | React 18 + TS + Vite: `app/`, `components/ui/`, `features/`, `services/api/`, `types/`, `styles/tokens.css` |
| `tests/unit`, `tests/integration`, `tests/e2e` | Jest; Jest + Supertest with mocked models; Playwright |
| `docs/phase-*` | 10 phase directories (0, 1, 1-verification, 1.1, 2, 3, 3.1–3.4), all present |
| `HireLens_Master_TRD.md`, `HireLens_Implementation_Plan.md` | Requirements and roadmap |

## Scripts

| Where | Commands |
|---|---|
| root | `npm start`, `npm run dev`, `npm run lint`, `npm test` |
| `frontend/` | `npm run dev`, `build`, `typecheck`, `test` |
| `ai-service/` | `python -m pytest`, `uvicorn app.main:app` |
| E2E | `npx playwright test -c tests/e2e/playwright.config.ts` |

## Configuration

`.env` (local, git-ignored, values not inspected), `.env.example`, `ai-service/.env.example`, three Dockerfiles, `docker-compose.yml`, `.github/workflows/deploy.yml`, `eslint.config.js`, `frontend/nginx.conf`, `frontend/vite.config.ts`.

Versions on this machine: Node 24.13 (image: 22), Python 3.14.2 (image: 3.12), Docker 29.6.1.
