# CI and DevOps Audit

## Jobs

| Job | Detects | Permissions | Evidence | Blocks deployment |
|---|---|---|---|---|
| `test` | Lint, mocked API tests, critical advisories, loading | Read only | Existing | Yes |
| `ai-service` | AI tests and evaluation floors | Read only | Not yet run on GitHub | **Not yet** |
| `frontend` | Types, component tests | Read only | Not yet run on GitHub | **Not yet** |
| `live` | Real queue, races, access control | Read only | Not yet run on GitHub | **Not yet** |

All run on pushes and pull requests to `main`.

## Decision

**Problem:** a broken AI service, frontend or queue can deploy today, because `deploy` waits only for `test`.

**Evidence:** none of the three has run on GitHub. A rehearsal in clean Linux containers was started, but the computer's disk filled before any step ran.

**Decision:** do not enforce yet. An untested gate could block deployment for reasons unrelated to the code.

**To enforce:** push a branch, and once all three are green change one line in `.github/workflows/deploy.yml`:

```yaml
    needs: [test, ai-service, frontend, live]
```

`live` matters most: it is the only job that would have caught the Phase 3 queue failure and most defects in this audit. Until this is done, merge to `main` only after checking the three jobs by hand.

## Containers

| Check | Result |
|---|---|
| Full stack of six builds, starts and becomes healthy | Verified |
| Data kept after removing and recreating containers | Verified |
| API and worker recover from a Redis restart | Verified |
| API, worker and AI service run as non-root with `no-new-privileges` | Verified |
| Vulnerability scan of rebuilt images | **Not done**; the scan was not permitted in this session |

No existing container, volume or image was changed by the audit. See TEST_EXECUTION_REPORT for the disk incident.
