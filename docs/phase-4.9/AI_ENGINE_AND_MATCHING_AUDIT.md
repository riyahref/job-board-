# AI Engine and Matching Audit

## Skills in prose

**Yes, some were systematically missed.** On 18 new prose sentences written before any change, recall was 0.71 and precision 0.91. Causes: ambiguous names followed by ordinary words ("in Go after", "the Node version", "Excel sheets"), and missing phrases.

### Products merged into concepts (A-07)

The taxonomy listed products as alternative spellings of a concept. A resume naming dbt "matched" a job requiring Snowflake. The Phase 4 check missed it because its 20 pairs, and some labels, came from the same author.

About 40 products are now separate skills that *imply* their concept: Grafana still shows monitoring, but no longer shows Prometheus. The taxonomy grew from 142 to 185 skills, and 25 such pairs are now tested.

### Unknown skills (A-16)

| Option | Verdict |
|---|---|
| Guess that unfamiliar words are skills | Rejected: invents skills |
| Keep adding skills by hand | Never complete |
| **When a job asks for an unknown skill by name, look for that exact name in the resume's own text** | Chosen. Literal, quoted as evidence, and respects "no experience with" |

Unknown skills nobody asked for are still missed.

## Matching

| Topic | Finding |
|---|---|
| Weights .55/.10/.25/.10 | Kept. No outcome data exists to justify others. They stay in code, versioned; making them adjustable per company would make scores incomparable |
| Calibration | Needed before anyone relies on the number. Until then it is an ordering aid with evidence |
| Unrelated years (A-15) | A bakery manager scored 8/100 for a Python job with no matching skill. Now 0, with the reason shown |
| "More evidence never lowers a score" | **Claim was too broad.** True for naming skills (400 random cases, no violation). Adding a *newer role* can cost an older skill up to 10%, by the recency rule. Documented and tested |
| Precision | Whole numbers shown, with confidence and "not a probability of being hired" |
| Missing data | No score when skills cannot be read |
| Double counting | A required skill affects three of four dimensions. Intended, but it means the score is mostly required-skill coverage |

## Career gap

All nine templates run and refer only to existing skills. Gaps and advice derive from the resume and target only; no experience is invented. Templates carry the taxonomy version and are HireLens opinions, as the page states.
