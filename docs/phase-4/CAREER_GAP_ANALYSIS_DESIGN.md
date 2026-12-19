# Career Gap Analysis Design

`GET /api/v1/ai/career-gap?jobId=` or `?role=`, for candidates and their own resumes. Calculated on request and not stored.

## Targets

- **A job:** its analyzed requirements, active jobs only.
- **A role:** one of nine templates in `role_profiles.json`. Each response carries the notice that these are HireLens-authored templates, not statistics about the job market.

## Output

Evidence and advice are separate lists and never mixed.

| List | Content |
|---|---|
| `evidence` | Skills found, with quotes, and whether they are shown in use or only listed |
| `gaps` | What is missing, with a type and one recommendation |

| Gap type | Meaning | Recommendation |
|---|---|---|
| `not_found` | Nothing in the resume | One small, checkable piece of work for that kind of skill |
| `related_only` | Adjacent skill present | Same, starting from the skill they have |
| `listed_only` | Named without an example | Add an example, "only include work you did" |

Required gaps come first. Each recommendation names the gap it answers. Years are compared only if the job states them.

## Deliberate limits

No course links, salary claims, time-to-learn estimates or outcome promises, because there is no data behind them. Output says that a skill the candidate has but did not write down will appear as a gap. The wording comes from templates and is the same for every candidate with the same gap.
