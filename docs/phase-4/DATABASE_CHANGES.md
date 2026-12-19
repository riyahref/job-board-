# Database Changes

> Audited in Phase 4.9. Corrections and current behaviour: `docs/phase-4.9/`.

Additive only. No field was renamed, retyped or removed, and no migration has to run before deploying.

| Collection | New fields |
|---|---|
| users | `talentDiscovery { isDiscoverable: false, consentedAt }` |
| resumeanalyses | `source` (`saved` or `application`), `taxonomyVersion`, `skillIds`, `demonstratedSkillIds`, `projectSkillIds` |
| jobanalyses | `taxonomyVersion`, `skillIds`, `requiredSkillIds` |
| jobmatches | `evaluationStatus`, `taxonomyVersion`, `jobContentHash`, `requirements`, `confidence`, `notice` |
| aiprocessingjobs | `requestedBy` |

New indexes: `resumeanalyses.resumeId`, `resumeanalyses.skillIds`, `jobanalyses.skillIds`, and a partial index on `users.talentDiscovery.isDiscoverable`.

For `source: application`, `resumeId` holds the **application id**. The analysis belongs to the file that was submitted, so it is unaffected when the candidate changes their saved resumes.

## Rolling out

1. Deploy API and AI service together. Indexes are built at startup.
2. `docker compose exec api node scripts/reindex-ai.js` counts what is missing.
3. Add `--apply` to queue it. It is safe to repeat.

Until step 3, existing jobs appear in smart search only through keywords.

## Rolling back

Redeploy the previous images. Old code ignores the new fields and finds its own version 1 analyses, which were left in place. Discovery consent is kept but unused.

## Deletion

Deleting a resume, withdrawing an application or deleting a job now also deletes the analyses and matches made from it. Jobs that are merely closed keep theirs.
