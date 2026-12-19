# Initial Codebase Assessment

**Independence:** the same assistant that built Phase 4 performed this audit. To limit bias, suspected defects were written as tests and run against the unchanged code first. A review by someone else is still worthwhile.

## Starting point

- Branch `main`, last commit `13a38b9`. 64 changed or new paths, nothing committed since Phase 1.
- The Phase 4 reports marked all modules Done, with 23 + 16 + 89 + 15 + 4 tests passing.

## Result of testing the claims

15 suspected backend defects were written as live tests. **14 failed on the Phase 4 code**, so they were real. Two further probes, a Redis restart and unseen prose, also failed.

| ID | Sev | Finding | Contradicts |
|---|---|---|---|
| A-01 | P0 | After a Redis restart the API never reconnects; every signed-in request fails until someone restarts it | - |
| A-02 | P1 | Deactivated users keep full access, including talent search (HO-10) | - |
| A-03 | P1 | The owner of a deleted, verified company can still search opted-in candidates | "verified companies only" |
| A-04 | P1 | Work finishing during a deletion leaves orphaned resume or job data | "deleted in the same request" |
| A-05 | P1 | Deleting a saved resume destroys the file behind submitted applications (HO-12) | - |
| A-06 | P1 | Withdrawing an application never deletes its file | "removes everything" |
| A-07 | P1 | Distinct products treated as one skill: dbt = Snowflake, Grafana = Prometheus, Jest = JUnit and others | "0 wrong merges" |
| A-08 | P1 | Re-running an analysis, or any job edit, while the queue is down turns a good analysis into a failed one | "completed results are kept" |
| A-09 | P1 | With over 500 resumes, the best match can be left out | Documented as a limit |
| A-10 | P2 | Applicants with unreadable or pending resumes silently missing from search | - |
| A-11 | P2 | Search and gap responses from a different AI version accepted | "cannot store mislabelled data" |
| A-12 | P2 | Undoing a job edit shows the analysis of the undone text | - |
| A-13 | P2 | Draft jobs are public by id and by company (HO-14) | - |
| A-14 | P2 | No per-account limit on talent search | - |
| A-15 | P2 | Unrelated work years count as "relevant experience" | - |
| A-16 | P2 | Required skills outside the taxonomy reported missing even when the resume names them in a sentence | - |
| A-17 | P2 | Recruiter "Pause" always fails (HO-15); the test named "posts and pauses job" never pressed it | Test name |
| A-18 | P3 | Deleted resume's analysis stays on screen | - |
| A-19 | P3 | Candidates are not told that applying triggers automatic analysis | Listed as open |
