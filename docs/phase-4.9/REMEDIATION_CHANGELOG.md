# Remediation Changelog

| ID | Change | Main files | Test |
|---|---|---|---|
| A-01 | Redis reconnects without limit; cache skipped while away | `src/config/redis.js`, `middleware/cache.js` | Container and process restart checks |
| A-02 | `protect` rejects deactivated accounts | `middleware/auth.js` | live, browser |
| A-03 | Deleted companies cannot search | `searchController.js` | live |
| A-04 | Second purge after deletes; worker re-checks jobs | `aiAnalysis.js`, `aiQueue.js`, three controllers | live, 3 cases |
| A-05, A-06 | Files deleted only when nothing refers to them | `aiAnalysis.js` `releaseResumeFile` | live, 2 cases |
| A-07 | About 40 products separated from concepts | `skill_taxonomy.json` | pytest, evaluation |
| A-08 | Current results are not queued again | `aiJobs.js` | live, 2 cases |
| A-09 | Search limit 5,000, ranked in batches | `searchController.js` | live |
| A-10 | `meta.notSearchable` and a notice | `searchController.js`, `TalentSearchPage.tsx` | live, Vitest |
| A-11 | Versions checked on every AI response | `aiClient.js` | live |
| A-12 | Analyses of earlier job text removed | `aiAnalysis.js` | live |
| A-13 | Drafts hidden from public routes; job views no longer clear the cache (HO-16) | `jobController.js` | live |
| A-14 | Limit per account | `rateLimiter.js`, `talentRoutes.js` | live |
| A-15, A-16 | Relevant years; unknown skills named in text | `matching_engine.py`, `extractor.py`, `concept_search.py` | pytest |
| A-17 | `paused` accepted | `jobValidator.js` | browser |
| A-18, A-19 | Panel cleared; notice on the application form | `CandidatePages.tsx`, `JobsPages.tsx` | browser (A-18) |
| Worker | Optional separate process | `worker.js`, `server.js`, `docker-compose.yml` | Container checks |

Test support: `tests/live/hardening.test.js` (15 cases), `tests/live/setup.js`, two new browser tests, two evaluation sets. Mocked test users gained `isActive: true`, which real users always have.

## API changes

| Route | Change |
|---|---|
| `POST /ai/resumes/:id/process` | 200 with `job: null` when the result is already current; was always 202 |
| `POST /talent/search` | `meta.notSearchable`; 429 after 60 searches in 15 minutes; 403 for deleted companies |
| `GET /jobs/:id`, `GET /jobs/company/:id` | Drafts no longer returned |
| `PATCH /jobs/:id` | Accepts `status: "paused"` |
| All signed-in routes | 401 for deactivated accounts |

No database fields changed.

## Upgrading

1. `docker compose up -d --build`
2. `docker compose exec api node scripts/reindex-ai.js --apply`
