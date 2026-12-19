# AI Intelligence Architecture (Phase 4)

> Audited in Phase 4.9. Corrections and current behaviour: `docs/phase-4.9/`.

Phase 4 extends the Phase 3 design. No service, database or queue technology was added.

## Request flow

```
Browser -> Node API (auth, ownership, MongoDB)
             |- short calls: query understanding, ranking, gap analysis  -> FastAPI (stateless)
             |- long work:   BullMQ queue -> worker in the API process   -> FastAPI (stateless)
```

- **Node decides who may see what.** FastAPI receives only data Node has already authorized, stores nothing and knows no users.
- **MongoDB is canonical.** Analyses and matches are derived data that can be rebuilt with `npm run ai:reindex`.
- **Everything is deterministic.** No language model is called and nothing leaves the deployment. The `providers/llm` interface is untouched and unused.

## What was assessed and what changed

| Phase 3 part | Finding | Decision |
|---|---|---|
| Queue | Resume and match jobs could never be added: BullMQ rejects ids containing `:` in that form | Hashed ids; finished jobs are removed so work can be re-run |
| Resume parser | Same skill list attached to every job entry, so it claimed skills the text did not contain; C++ and C# never detected | Rewritten (parser 2.0.0) |
| Job parser | Flat list of every skill mentioned | Required and preferred requirements, with alternatives |
| Score | `.50/.15/.20/.15`, experience scored by counting title words | Replaced (score 2.0.0), see ADVANCED_MATCHING_ENGINE_DESIGN |
| Schemas | Flat lists only | Kept; richer fields added beside them |

## Modules

| Concern | AI service | Node |
|---|---|---|
| Skills | `services/skills/` + `data/skill_taxonomy.json` | - |
| Parsing | `services/parsing/` | `services/aiAnalysis.js` |
| Matching | `services/matching/` | `controllers/aiController.js` |
| Career gap | `services/gap/` + `data/role_profiles.json` | `controllers/aiController.js` |
| Search | `services/search/` | `controllers/searchController.js` |
| Queueing | - | `services/aiJobs.js`, `queues/aiQueue.js` |

## Versions

`ai-service/app/versions.py` and `src/config/aiVersions.js` hold the parser, score and taxonomy versions. A unit test keeps them equal, and the worker refuses a result whose version differs from its own, so a half-finished deployment cannot store mislabelled data.

A result is current only if its versions match and, for matches, the job text has not changed. Outdated matches are recalculated on request and shown as outdated until then.

**When changing the taxonomy or parser:** raise the version in both files, deploy API and AI service together, then run the reindex script.

## Failure behaviour

| Failure | Result |
|---|---|
| Unreadable file | Fails once, with a reason the candidate can act on |
| AI service down, queued work | Three attempts, then marked failed; can be requested again |
| AI service down, job search | Falls back to keyword search and says so |
| AI service down, talent search or gap | 503 with a plain message |
| Queue down | 503, record marked failed; applying and posting jobs still succeed |
| Worker dies mid-job | Request counts as stale after 10 minutes and can be repeated |
