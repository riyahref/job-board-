# Security and Privacy Review

> Audited in Phase 4.9. Corrections and current behaviour: `docs/phase-4.9/`.

Reviewed by the implementer, not independently.

## Controls

| Risk | Control | Checked by |
|---|---|---|
| Search reveals other companies' applicants | Authorized list built before matching | Live |
| Search reveals people who did not agree | Opt-in, off by default, verified companies only | Live |
| Contact details in results | Removed from quotes; discoverable results carry no quotes or ids | Live, unit |
| Score attached to someone else's application | Candidate `applicationId` ignored; recruiter results tied to the submitted resume | Live |
| Draft job contents | 404 for everyone but owner and admin | Live |
| Data surviving deletion | Deleted in the same request; worker re-checks after processing and cannot recreate it | Live (deletion), by reading (race) |
| Prompt injection | No language model. Resume text is only ever data | Unit |
| Hostile input | Length limits on every field, bounded patterns, 500-document cap | Unit |
| Internal AI routes called directly | Shared secret, constant-time comparison | Unit |
| Private text in logs | AI validation errors, which can echo input, are not logged or returned | By reading |

## Data handling

No data goes to any outside AI provider. Adding one needs a written data policy first (P3-LLM-01).

Submitting an application now analyzes the resume automatically for that employer. **The application form does not say this.** Wording should be added before launch, and reviewed for the markets served.

## Fairness

Protected characteristics and direct proxies are not read. Remaining concerns: years of experience correlate with age; people who write short resumes score lower; the taxonomy is strongest for software roles, so other professions get weaker results. Results are never used for automatic decisions. No bias audit on real data has been done, and some jurisdictions require one for tools like this.

## Open and not caused by Phase 4

HO-09 (resume links never expire), HO-10 (deactivated users keep access until the token expires) and HO-13 (default secrets) should be fixed before any staging deployment. See `docs/claude-handover/KNOWN_ISSUES_AND_RISK_REGISTER.md`.
