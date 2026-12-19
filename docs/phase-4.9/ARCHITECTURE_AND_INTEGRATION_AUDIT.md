# Architecture and Integration Audit

## Confirmed by running it

- Node decides access; the AI service is stateless and receives only authorized data.
- Queue, worker, AI service and MongoDB work together in containers, through nginx.

## HO-01 to HO-08

| Issue | Status |
|---|---|
| HO-01, 02 Queue and re-runs | Holds. Re-running a *current* result now returns it instead of repeating identical work |
| HO-03, 04 Score bound to the right application | Holds |
| HO-05 Scores refresh when a job changes | Holds |
| HO-06 Skills only where mentioned | Holds |
| HO-07 Deletion | **Was incomplete** (A-04, A-06). Fixed |
| HO-08 Draft analysis private | Held, but the draft job itself was public (A-13). Fixed |

## Versions

`src/config/aiVersions.js` mirrors `ai-service/app/versions.py`; a unit test compares them. Now parser 2.1.0, score 2.1.0, taxonomy 2026.12.2.

Phase 4 checked versions only when parsing. Every AI response is now checked in `src/services/aiClient.js`, and a mismatch becomes 503 for users or a retried job in the queue. Search reads only analyses made with the current taxonomy.

**After deploying, run the reindex script.** Until then, resumes analyzed earlier are counted as "not searched" and jobs are found by keyword.

## Integration decisions

| Problem | Options | Chosen |
|---|---|---|
| Redis client gives up after 3 tries | Exit and let Docker restart; keep retrying | Keep retrying, at most 3 s apart. The cache is skipped while disconnected so public pages stay fast (23 ms measured) |
| Main client and queue use different TLS settings for `REDIS_URL` | Leave; share | Shared. **Not verified** against a TLS Redis |
| Unneeded reruns | Reset and requeue; skip if current | Skip. Results are deterministic |
