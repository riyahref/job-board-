# AI Evaluation Assessment

All data is synthetic and has one author. **Nothing here measures accuracy on real resumes or hiring.**

## Problems in the Phase 4 evaluation

| Problem | Correction |
|---|---|
| Labels repeated the taxonomy's own merges ("Set up Prometheus and Grafana" labelled "monitoring"), hiding A-07 | Relabelled with what the text names; 25 product pairs added |
| "Precision@5" was divided by results *shown*, not by 5, which flatters a search returning few results | Both are now reported |
| Held-out data had been used for a fix | New set, scored once, not tuned on |

Relabelled sets are not directly comparable with the Phase 4 figures.

## Results

| Skill extraction | Precision | Recall | Phase 3 precision / recall |
|---|---|---|---|
| **New held-out set, first and only run, 16 sentences** | **1.00** | **0.69** | 0.60 / 0.19 |
| Prose set, before fixes | 0.91 | 0.71 | 0.67 / 0.29 |
| Prose set, after fixes (no longer unseen) | 1.00 | 1.00 | 0.67 / 0.28 |
| Development set | 1.00 | 0.80 | 0.72 / 0.26 |

The first and last columns agree with Phase 4's held-out recall of 0.68: **expect about three in ten skills in prose to be missed**. Misses in the new set: Flask after "three", deep learning and NLP described without naming them, Pulumi and ClickHouse.

| Search, 7 held-out queries | Concept | Keyword |
|---|---|---|
| Precision@5, standard | 0.486 | 0.429 |
| Precision of results shown | 0.836 | 0.614 |
| Recall@5 | 0.914 | 0.843 |
| nDCG@5 | 0.909 | 0.918 |
| MRR | 0.929 | 1.000 |

With fewer than five relevant people for most queries, standard precision@5 cannot come near 1.

Ranking pairs 25 of 25 (Phase 3: 23), missing skills 6 of 6. Both sets are small and easy. Repeat runs are identical.

## What the data supports

| Conclusion | Supported? |
|---|---|
| Better than the Phase 3 parser | Yes |
| Rarely reports a skill that is not in the text | Yes, on this data |
| Search is clearly better than keywords | No. Cleaner results, ranking about equal |
| Scores predict suitability | **No evidence at all** |

## Data needed

1. 100 or more real resumes with consent, anonymized, labelled by two people who did not write the taxonomy, with their agreement reported.
2. 50 or more real recruiter searches with judged results.
3. 30 or more jobs with applicants ordered by experienced recruiters.
4. A comparison of results across groups, with legal advice, before using scores in selection.

`python -m evaluation.run_eval` reproduces all figures. Outputs: `ai-service/evaluation/results/2026-12-19_audit_first_run.json` and `2026-12-19_phase49_final.json`.
