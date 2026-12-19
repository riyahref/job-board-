# Phase 4 Gate Decision

> Audited in Phase 4.9. Corrections and current behaviour: `docs/phase-4.9/`.

**Phase 4 scope: PASS.** All eight modules are implemented and their tests pass against real services.

**Staging or production: NOT YET.**

## Required before staging

| Item | Why |
|---|---|
| HO-09 Resume links never expire | Anyone holding a link keeps access to a private resume |
| HO-10 Deactivated users keep access | Up to seven days |
| HO-13 Default secrets | The local AI secret is the published default |
| One real Cloudinary upload, analysis and deletion | Never exercised |
| Vulnerability scan of rebuilt images, SEC-01r | Seven high findings were open |
| OPS-01, OPS-02 | Staging configuration and TLS |
| Application form wording on automatic analysis | Candidates are not told |

## Required before relying on scores

Evaluation on real, consented data, and a fairness review. Until then scores must be presented as they are now: an estimate with its evidence, for a person to judge.

## Owner decisions

1. Commit this work. Pushing `main` deploys to Railway, so use a branch.
2. Make the new CI jobs block deployment.
3. Keep talent discovery as built, or leave it out until inviting candidates is designed.
