# Data Integrity and API Security Audit

## Deletion

| Case | Before | Now |
|---|---|---|
| Analysis finishes while a resume or application is being deleted | Orphan left | Removed before and after the delete, and the worker checks again |
| Job deleted during analysis | Orphan left | Worker checks and removes |
| Saved resume deleted, application still uses the file | **Recruiter's copy destroyed** | File kept while anything refers to it |
| Application withdrawn | File kept forever | Deleted if nothing refers to it |

Processing records are kept. They hold ids, not resume content, and have no expiry yet.

Files are deleted on a best-effort basis, as before: if Cloudinary is down, a file can remain without any record.

## Queue

| Case | Result |
|---|---|
| Worker killed mid-job | Finished by the restarted worker, after 91 s; stored once |
| Two workers, 12 jobs | All done, none twice |
| Redis restarted with work waiting | Work kept |
| Bad file | Fails once with a readable reason, can be retried |

## Access control

| Check | Result |
|---|---|
| Reading another user's analysis, match or processing record | Refused |
| Attaching a score to another application | Refused |
| Extra fields in requests | Not stored; update fields are listed explicitly |
| Draft jobs | 404 on both public routes; owners use `/jobs/my/posted` |
| Deactivated accounts | 401 at once on every route |
| Role | Comes from the signed token, so a role change applies at next sign-in |

## Prompt injection and logs

No language model is used, so instructions in a resume have nothing to act on. Validation errors that could contain resume text are neither logged nor returned.

## Still open

See FINAL_RISK_REGISTER. The main one is HO-09: resume links do not expire.
