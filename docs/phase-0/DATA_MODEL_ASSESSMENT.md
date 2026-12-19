# Data Model Assessment — HireLens (`job-board-api`)

**Date:** 2026-12-18  
**ODM:** Mongoose `^9.7.1`

---

## 1. Existing Models Overview

| Model | Collection | Key Relationships | Indexes |
|---|---|---|---|
| `User` | `users` | Referenced by `Company.user`, `Job.postedBy`, `Application.candidate` | `email` (unique), `role` |
| `Company` | `companies` | `user` → `User` (unique 1:1) | `user` (unique), `industry`, `isVerified`, `name` (text) |
| `Job` | `jobs` | `company` → `Company`, `postedBy` → `User` | `company`, `status`, `jobType`, `experienceLevel`, `location.city`, `salary.min/max`, `title/description/skills` (text) |
| `Application` | `applications` | `job` → `Job`, `candidate` → `User`, `company` → `Company` | `{ job: 1, candidate: 1 }` (unique), `candidate`, `company`, `status` |

---

## 2. Findings & Risks

1. **No Soft-Delete / Archival Support (P0):**
   - `Company.findByIdAndDelete` and `Job.findByIdAndDelete` perform hard deletes without cascading or archiving dependent `Job` and `Application` documents, creating orphaned references.
2. **Non-Atomic Counter (`Job.totalApplications`) (P1):**
   - Incremented/decremented via separate `Job.findByIdAndUpdate` calls outside a transaction.
3. **Missing Compound Indexes for Common Queries (P2):**
   - `Job.find({ status: 'active' }).sort('-createdAt')` would benefit from `{ status: 1, createdAt: -1 }`.
   - `Application.find({ company, status }).sort('-createdAt')` would benefit from `{ company: 1, status: 1, createdAt: -1 }`.
4. **Password Reset Fields Unused (P2):**
   - `User` defines `passwordResetToken` and `passwordResetExpires`, but no password-reset endpoints exist.
5. **Validator / Schema Mismatch (P2):**
   - `User.name` allows `maxlength: 50` in Mongoose, but `authValidators.js` restricts `nameField` to `max(30)`.
