# AI Evaluation Framework

> Audited in Phase 4.9. Corrections and current behaviour: `docs/phase-4.9/`.

```
cd ai-service
python -m evaluation.run_eval --json result.json
```

**All data is synthetic** and was written by the same author as the taxonomy. The figures catch regressions and compare versions. They are not an estimate of accuracy on real resumes, and should not be quoted as one.

## Data

| File | Use |
|---|---|
| `skills.json` | 62 labels, 20 pairs that must stay different, 36 sentences |
| `retrieval.json` | 16 resumes, 14 graded queries, 4 jobs with 25 "A fits better than B" pairs, 6 missing-skill cases |
| `heldout.json` | 20 labels, 6 pairs, 14 sentences, 7 queries, written after the first fixes |

Skills outside the taxonomy are labelled too, so recall counts them as misses. `baseline_v1.py` is a frozen copy of the Phase 3 logic.

## Results

| Measure | Phase 3 | First run | Final |
|---|---|---|---|
| Skill extraction precision | 0.724 | 1.000 | 1.000 |
| Skill extraction recall | 0.273 | 0.753 | 0.792 |
| False skills, 36 sentences | 8 | 0 | 0 |
| Label normalization | - | 0.952 | 1.000 |
| Wrongly merged pairs | - | 0 of 20 | 0 of 20 |
| Pairwise ranking, 25 pairs | 0.92 | 1.00 | 1.00 |
| Missing-skill detection, 6 skills | - | 1.00 / 1.00 | 1.00 / 1.00 |

Held-out set, **first run**, the fairest figures available:

| Measure | Phase 3 | Phase 4 |
|---|---|---|
| Extraction precision | 0.727 | 1.000 |
| Extraction recall | 0.320 | 0.680 |
| Normalization | - | 0.850 |

The held-out run exposed a phrase problem ("a React dashboard"), which was fixed; recall on that set is now 0.840. It is no longer unseen, so write a new set before tuning again. Search results are in SEMANTIC_SEARCH_ARCHITECTURE.

Ranking pairs and missing-skill cases are few and mostly clear-cut, so a perfect score there means little more than "not broken".

Latency on the development machine, inside the AI service: parse 0.8 ms, match 0.2 ms, understand a query 0.2 ms, rank 500 documents 12 ms (median). Network, PDF download and extraction are not included.

Failure handling: empty, mislabelled, truncated, broken and oversized files each give their own error code and none raises an unhandled error.

Full outputs: `ai-service/evaluation/results/`.

## Regression floors

`test_evaluation.py` fails if any false skill or wrong merge appears, extraction recall falls below 0.75, pairwise ranking below 0.95, or development nDCG@5 below 0.90.

## Next

Collect consented, anonymized resumes and real searches, labelled by two people who did not write the taxonomy. Until then real-world accuracy is unknown.
