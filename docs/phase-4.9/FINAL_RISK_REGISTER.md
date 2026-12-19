# Final Risk Register

> Superseded by the open risks in `docs/product-completion/IMPLEMENTATION_AND_GATE_REPORT.md`.

## Closed in this phase

A-01 to A-19, including HO-10, HO-12, HO-14, HO-15 and HO-16.

## Open

| ID | Sev | Risk | Needed | Blocks |
|---|---|---|---|---|
| R-01 | P1 | Corrected live suite not run | 31 of 31 | **Phase closure** |
| HO-11 | P1 | All work since Phase 1 exists on one computer, uncommitted | Commit to a branch | **Phase closure** |
| HO-09 | P1 | Resume links do not expire. Withdrawal now deletes unshared files, which limits this | Links that expire, tested on a real account | Staging |
| HO-13 | P1 | Known default secrets in Compose | Own secrets; refuse to start with the defaults | Staging |
| SEC-01r | P1 | Seven high findings at the last scan; images since rebuilt, not scanned | Scan and fix | Staging |
| R-02 | P2 | CI jobs not enforced | One green run, then one line | Staging |
| R-03 | P2 | Cloudinary and email never tested for real | One full upload, apply, withdraw cycle | Staging |
| OPS-01, 02 | P2 | Staging configuration and TLS | Set up | Staging |
| R-04 | P1 | Accuracy and fairness on real data unknown | See AI_EVALUATION_ASSESSMENT | Relying on scores |
| HO-18 | P2 | 100 requests per 15 minutes per address can lock out an active user or a shared office | Limit per account, higher for reading | Production |
| R-05 | P2 | Owner of a deleted company can still read earlier applicants and post jobs (found by reading, not tested) | Decide the rule; refuse centrally | Production |
| OPS-03, 04 | P2 | No monitoring, alerts or tested backups | Set up | Production |
| DEP-01 | P2 | Cloudinary 2, Nodemailer 10, React Router 7 | Upgrade | Production |
| R-06 | P3 | Processing records never expire | Remove after 90 days | - |
| R-07 | P3 | Taxonomy kept by hand, mainly software roles | Review unrecognized skills regularly | - |
| HO-17 | P3 | Duplicate code in the application controller, unused reset fields, unrestricted sort | Tidy | - |

## Deferred

Outreach to candidates, embeddings, external language models (P3-LLM-01), scanned PDFs.
