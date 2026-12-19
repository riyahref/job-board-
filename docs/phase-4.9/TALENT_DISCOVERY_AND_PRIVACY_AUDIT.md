# Talent Discovery and Privacy Audit

## Verified

- Other companies' applicants affect neither results nor counts.
- People who did not opt in never appear. Opting out, or deactivating the account, works on the next search.
- No email, phone, resume link or internal id is returned for opted-in candidates.

## Fixed

- Deleted companies and deactivated recruiters could search (A-02, A-03).
- 60 searches per account per 15 minutes, in addition to the limit per address (A-14). Searches are audited without their text.
- The page now says how many resumes were not searched (A-10).

## The 500-resume limit

**Not acceptable.** The limit cut by date before ranking, so a strong older applicant vanished; this was reproduced with 600 newer resumes.

Relevance does not depend on other documents, so batches can be ranked separately and merged. The limit is now 5,000, in batches of 500. Ranking 5,000 takes about 0.14 s inside the AI service; the full request at that size was not measured. If a company exceeds it, the page still says so.

## Concept search or embeddings

Keep concept search. It returns fewer irrelevant people than keywords and explains each match, but does not rank better on held-out queries. Conditions for revisiting are in `docs/phase-4/SEMANTIC_SEARCH_ARCHITECTURE.md`.

## Candidate outreach

**Separate milestone.** It needs its own consent, limits, blocking and abuse handling. Acceptance criteria:

1. The company sends an invitation for a specific job; no contact details are shown.
2. The candidate accepts or declines, and can block the company.
3. Invitations are limited per company and audited.

Until then, discovery shows recruiters people they cannot reach. Nothing leaks, but the feature is only half useful.
