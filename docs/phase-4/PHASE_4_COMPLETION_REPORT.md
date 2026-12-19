# Phase 4 Completion Report

> Audited in Phase 4.9. Corrections and current behaviour: `docs/phase-4.9/`.

| Module | Status | Note |
|---|---|---|
| 4.1 Assessment and architecture | Done | |
| 4.2 Skill engine | Done | Misses unknown skills in prose |
| 4.3 Matching | Done | Weights are uncalibrated design choices |
| 4.4 Semantic search | Done as concept search | No embeddings, by decision |
| 4.5 Career gap | Done | Nine role templates |
| 4.6 Talent discovery | Done | No way to contact a discovered candidate |
| 4.7 Evaluation | Done | Synthetic data only |
| 4.8 Frontend | Done | |
| Pipeline repair | Done | HO-01 to HO-08 |

## Files

**AI service.** New: `app/versions.py`, `app/data/`, `services/skills/`, `services/gap/`, `services/search/`, `services/matching/coverage.py`, `schemas/gap.py`, `schemas/search.py`, two routes, `evaluation/`, six test files. Rewritten: both parsers, matching engine, resume, job and matching schemas. Edited: `main.py`, health, resume, job and matching routes.

**API.** New: `config/aiVersions.js`, `services/aiAnalysis.js`, `services/aiJobs.js`, `controllers/searchController.js`, `routes/talentRoutes.js`, `validators/talentValidator.js`, `scripts/reindex-ai.js`. Rewritten: `aiController.js`, worker functions in `aiQueue.js`. Edited: `aiClient.js`, `app.js`, candidate, application and job controllers, AI, candidate and job routes, five models.

**Frontend.** New: `features/ai/` (five files), `ai.test.tsx`. Edited: candidate, recruiter and job pages, `App.tsx`, `AppLayout.tsx`, types, `tokens.css`, `vite.config.ts`.

**Other.** `tests/live/`, `tests/e2e/ai/`, `tests/unit/aiVersions.test.js`, CI jobs, `.gitignore`, `package.json` scripts, README.

Nothing was committed, pushed or deployed.

## Beyond the brief

- The job form has an optional "Required skills" field, because the API supported it and stated skills give better results.
- Deleting a resume or application now removes its AI data.

## New technical debt

- The AI worker still runs inside the API process.
- Talent search ranks the newest 500 resumes only and says when it was cut off.
- The taxonomy is maintained by hand and leans towards software roles.
- The new CI jobs do not block deployment. Adding them to `needs` of the deploy job is recommended.
