# Semantic Search Architecture

> Audited in Phase 4.9. Corrections and current behaviour: `docs/phase-4.9/`.

## Decision: concept search, no vector database

The need is that "distributed systems" finds someone who wrote "Kafka" and "microservices". MongoDB text search cannot do that, since it matches word stems only. The skill taxonomy can, and it also explains each match, which an embedding cannot.

This is **not** embedding search. It knows the relations in the taxonomy and nothing else; other words are compared literally with job titles.

### Evidence

Synthetic data, 16 resumes. Keyword baseline counts query words in the full resume text.

| Query set | Method | P@5 | R@5 | nDCG@5 | MRR |
|---|---|---|---|---|---|
| Development, first run before fixes | Concept | 0.476 | 0.679 | 0.678 | 0.714 |
| Development, final | Concept | 0.724 | 1.000 | 0.968 | 1.000 |
| Development | Keyword | 0.406 | 0.721 | 0.722 | 0.762 |
| **Held-out, 7 queries** | Concept | 0.836 | 0.914 | 0.909 | 0.929 |
| **Held-out, 7 queries** | Keyword | 0.614 | 0.843 | 0.918 | 1.000 |

On held-out queries concept search returned fewer irrelevant people and found more of the relevant ones, but did **not** rank better than keywords. Seven queries are too few to settle this. Real queries should be collected before investing further.

### Vector search assessment

| Topic | Assessment |
|---|---|
| Embedding model | A small local sentence model (384 dimensions) would keep resumes in-house, at the cost of a PyTorch-sized image and more memory. A hosted model would send resume text to a third party, which the project rules forbid without a written data policy |
| Index and authorization | One collection per entity, with company and consent filters inside the vector query. Filtering afterwards leaks through counts and ranking |
| Sync and deletion | A second store must be updated on every upload, edit, consent change and deletion, each a place where private data can survive |
| Cost | Another stateful service to secure, monitor and back up, while OPS-03 and OPS-04 are still open |

**Revisit when** any of these holds: a set of at least 50 real judged queries shows recall below 0.8; more than 500 authorized resumes per search is normal; or searches need meaning outside skills. Qdrant, or MongoDB Atlas vector search, would then be compared.

## How a search runs

1. **Understand.** Extract skills, exclusions ("not PHP"), years, remote, level and job type; expand to related skills.
2. **Authorize.** Node builds the list of resumes this user may search. See RECRUITER_TALENT_DISCOVERY.
3. **Retrieve.** MongoDB, limited to that list, newest 500.
4. **Rank.** FastAPI receives opaque ids, skill ids, role titles and dates. No names or contact details.
5. **Explain.** Each result lists which requirement was met and through which skill.

Job search uses the same steps on active jobs, public fields only. It falls back to MongoDB text search when no skill is recognized, nothing matches, or the AI service is down, and reports `mode: keyword`.

## Index upkeep

`skillIds` on ResumeAnalysis and JobAnalysis have multikey indexes. They are written with the analysis, so they cannot drift from it. Creating or editing a job queues its analysis. An edited job is hidden from concept results until the new analysis is ready, but keyword search still finds it. Deleting a resume, withdrawing an application or deleting a job removes the derived data in the same request.
