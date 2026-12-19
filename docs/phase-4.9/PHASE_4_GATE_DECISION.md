# Phase 4 Gate Decision (Phase 4.9)

## CONDITIONAL PASS

This replaces the PASS in `docs/phase-4/PHASE_4_GATE_DECISION.md`, which was given too early: 19 defects were found afterwards, several in security and data integrity.

## Why not PASS

1. The corrected live suite has not been run in full (30 of 31 at the last run).
2. No CI job for the AI service, frontend or live suite has ever run.
3. The audit was not independent of the implementation.

## Why not FAIL

Every security and data-integrity defect that was found and reproduced is fixed and covered by a test that failed before. Core functions work in containers, including after crashes.

## Conditions for PASS

| # | Condition | Accepted when |
|---|---|---|
| 1 | Live suite | `npm run test:live` reports 31 of 31 |
| 2 | Work is committed | On a branch, not `main`: pushing `main` deploys |
| 3 | CI | `ai-service`, `frontend` and `live` green once, then added to `needs` |

## Production: NOT APPROVED

See the items marked Staging and Production in FINAL_RISK_REGISTER. Scores must remain an explained aid to a human decision.
