# Worker Architecture Decision

**Decision:** `worker.js` runs the AI queue as its own process in Docker Compose. The API still runs the worker itself unless `AI_WORKER_MODE=separate`.

## Problem

| Concern | In the API process |
|---|---|
| Shutdown | Stopping during a job took 14.8 s in testing. Docker allows 10 s by default, then kills the API too |
| Scaling | Every extra API copy adds a worker, and the reverse |
| Failure | A crash while handling a resume takes the API down |
| Secrets | Resume handling shares a process with the sign-in secret and mail password |

CPU was not a reason: parsing happens in the AI service.

## Options

1. **Keep as it was.** Simple, but with the problems above.
2. **Separate only.** Cleanest, but the Railway deployment starts only `server.js`, so all AI work there would silently stop.
3. **Same code, second entry point, chosen by a setting.** Chosen. No new service boundary or duplicated code.

## Details

- `server.js` starts the worker unless told otherwise. `docker-compose.yml` sets `separate` and adds `ai-worker`.
- The worker does not receive the JWT secret or mail settings.
- Health check: the worker makes a real call to Redis every 10 s and records it; the container is unhealthy after 40 s without one.
- 40 s to shut down, longer than one attempt at a job can take.

## Verified in containers, 18 of 18 checks

API accepts work with no worker; waiting work survives a Redis restart and runs when a worker returns; a killed job is completed; clean exit during a job; two workers do not duplicate; non-root, `no-new-privileges`.

The first container run failed: the new worker crashed at startup because of a wrong BullMQ call, which was then fixed.

## To do on Railway

Either leave it as it is, or add a second service running `node worker.js` and only then set `AI_WORKER_MODE=separate` on the API.

## Rolling back

Remove `AI_WORKER_MODE` and the `ai-worker` service. Queued work is unaffected.
