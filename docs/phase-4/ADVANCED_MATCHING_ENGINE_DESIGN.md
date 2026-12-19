# Advanced Matching Engine (score 2.0.0)

> Audited in Phase 4.9. Corrections and current behaviour: `docs/phase-4.9/`.

## Why the old weights were not kept

Nothing in the repository justified `.50/.15/.20/.15`, and two inputs were wrong: experience was scored by counting lines containing words like "engineer", and projects by counting lines starting with "project". A bakery office manager received full experience credit for a backend job. Keeping the weights on inputs that did not measure what they claimed would have kept the error.

## Formula

| Dimension | Weight | Measures |
|---|---|---|
| Required skills | 0.55 | Mean credit across required items |
| Preferred skills | 0.10 | Same, for preferred items |
| Relevant experience | 0.25 | Required skills shown in jobs (70%) and stated years reached (30%, only if the job states years) |
| Project relevance | 0.10 | Required skills shown in projects, or in work if that is stronger |

Credit per requirement = relation x evidence.

| Relation | | Evidence | |
|---|---|---|---|
| Has the skill | 1.00 | Shown in a job or project | 1.00 |
| Implied (FastAPI for Python) | 0.80 | Only listed | 0.85 |
| Related (Vue for React) | 0.25, or 0.40 with several | Last used over 5 years before the candidate's latest role | x 0.90 |

Related skills earn partial credit but are still reported as missing.

**The weights are design choices.** They were not fitted to hiring outcomes, because no such data exists here. Every result says so.

## Rules

- A dimension is dropped, and the rest re-weighted, only when the **job** gives nothing to compare. Gaps in a resume are never hidden.
- Adding evidence never lowers a score.
- Recency is measured from the candidate's own latest role, not today, so a career break costs nothing.
- For entry-level jobs and internships, projects count towards experience at 0.8.
- No penalty for more experience than asked.
- Name, contact details, location, school, graduation year and hobbies are never read. Tests change each and check that the score does not move.
- If the job or resume has no recognizable skills the result is `insufficient_data` and no number is shown.

Residual risk: years of experience correlate with age. The check is capped at what the job asks for and limited to 7.5% of the total before re-weighting.

## Output

Score, dimensions with the weights used, one row per requirement (status, what it rests on, quotes, note), strengths, gaps, recommendations, limitations, versions, `as_of` date, and **confidence** (high, medium, low) with reasons. Confidence describes how complete the input was, not how good the candidate is.

Results are reproducible for the same inputs, versions and `as_of`. The date matters only for how long a current job has lasted.

The result is an estimate for a person to weigh. Nothing in the platform reads it to reject, shortlist or sort applicants.
