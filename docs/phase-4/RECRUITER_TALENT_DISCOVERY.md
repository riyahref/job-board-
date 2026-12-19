# Recruiter Talent Discovery

> Audited in Phase 4.9. Corrections and current behaviour: `docs/phase-4.9/`.

`POST /api/v1/talent/search`, company accounts only. Page: `/recruiter/talent`.

## Who can be found

| Group | Condition | Recruiter sees |
|---|---|---|
| Applicants | Applied to this company, not withdrawn | Name, headline, skills, quotes from the submitted resume without contact details, application status |
| Discoverable | Candidate opted in **and** company is verified | Name, headline, skills and whether each is shown in use. No quotes, contact details, ids or resume |

Discovery is **off by default**. Candidates switch it on the profile page, where the text says what is shared. Switching off takes effect on the next search. Consent time is stored and each change is audited. Deactivated accounts never appear.

The authorized list is built before any matching, so other companies' applicants cannot influence results, counts or ranking.

## Search

- Plain-language query, the requirements of one of the company's own jobs, or both.
- Filters: applicants or discoverable only; only skills shown in experience or projects.
- Relevance describes fit to the search text. It is not the compatibility score and the page says so.
- One row per person, even with several applications.
- Each search is audited with its scope and result count, not its text.

## Not included

There is no way to contact a discoverable candidate from the result. Inviting people to apply needs product decisions on limits and blocking, so it is listed as follow-up work.
