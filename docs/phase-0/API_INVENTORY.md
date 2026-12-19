# API Inventory — HireLens (`job-board-api`)

**Date:** 2026-12-18  
**Base URL:** `/api/v1` (plus `/health`)

---

## 1. System & Health

| Method | Route | Controller | Auth | Validation | Notes |
|---|---|---|---|---|---|
| `GET` | `/health` | Inline (`src/app.js:53`) | Public | None | Returns `{ success, message, environment, timestamp }` |

---

## 2. Authentication (`/api/v1/auth`)

| Method | Route | Controller | Auth | Roles | Validation | Issues |
|---|---|---|---|---|---|---|
| `POST` | `/register` | `authController.register` | Public (`authLimiter`) | Any (`candidate`/`company`) | `registerSchema` | `nameField` max is 30 in Joi vs 50 in Mongoose |
| `POST` | `/login` | `authController.login` | Public (`authLimiter`) | Any | `loginSchema` | None |
| `POST` | `/logout` | `authController.logout` | Public | Any | None | **P0:** Sends double HTTP response; no JWT revocation |
| `GET` | `/me` | `authController.getMe` | `protect` | Any | None | None |

---

## 3. Companies (`/api/v1/companies`)

| Method | Route | Controller | Auth | Roles | Validation | Issues |
|---|---|---|---|---|---|---|
| `GET` | `/` | `companyController.getAllCompanies` | Public | Any | None | **P1:** Leaks `user.email`; **P2:** No pagination |
| `GET` | `/:id` | `companyController.getCompany` | Public | Any | None | **P1:** Leaks `user.email`; no ObjectId validation |
| `GET` | `/me/profile` | `companyController.getMyCompany` | `protect` | Any | None | Should restrict to `company` role |
| `POST` | `/` | `companyController.createCompany` | `protect` | `company` | `createCompanySchema` | Uses `...req.body` |
| `PATCH` | `/:id` | `companyController.updateCompany` | `protect` | `company`, `admin` | `updateCompanySchema` | **P1:** `isVerified` stripped by Joi; unreachable |
| `DELETE` | `/:id` | `companyController.deleteCompany` | `protect` | `admin`, `company` | None | **P0:** Leaves orphaned `Job` and `Application` docs |

---

## 4. Jobs (`/api/v1/jobs`)

| Method | Route | Controller | Auth | Roles | Validation | Issues |
|---|---|---|---|---|---|---|
| `GET` | `/` | `jobController.getAllJobs` | Public (`cache(120)`) | Any | None | **P1:** Raw `new RegExp(city, 'i')`; `sort` unvalidated |
| `GET` | `/:id` | `jobController.getJob` | Public (`cache(300)`) | Any | None | No ObjectId validation |
| `GET` | `/company/:companyId` | `jobController.getCompanyJobs` | Public (`cache(600)`) | Any | None | **P2:** No pagination; returns closed/draft jobs |
| `GET` | `/my/posted` | `jobController.getMyJobs` | `protect` | Any | None | **P2:** No pagination |
| `POST` | `/` | `jobController.createJob` | `protect` | `company`, `admin` | `createJobSchema` | **P1:** Does not invalidate jobs cache |
| `PATCH` | `/:id` | `jobController.updateJob` | `protect` | `company`, `admin` | `updateJobSchema` | **P1:** Does not invalidate jobs cache |
| `DELETE` | `/:id` | `jobController.deleteJob` | `protect` | `company`, `admin` | None | **P1:** Does not invalidate jobs cache; orphans applications |

---

## 5. Applications (`/api/v1/applications`)

| Method | Route | Controller | Auth | Roles | Validation | Issues |
|---|---|---|---|---|---|---|
| `GET` | `/my` | `applicationController.getMyApplications` | `protect` | `candidate` | None | **P2:** No pagination |
| `POST` | `/job/:id` | `applicationController.applyToJob` | `protect` | `candidate` | `upload.single('resume')` | **P0:** Duplicate controller; `createApplicationSchema` unused; non-transactional counter |
| `DELETE` | `/:id/withdraw` | `applicationController.withdrawApplication` | `protect` | `candidate` | None | Non-transactional counter decrement |
| `GET` | `/company` | `applicationController.getCompanyApplications` | `protect` | `company`, `admin` | None | `status` query param unvalidated |
| `GET` | `/job/:jobId` | `applicationController.getJobApplications` | `protect` | `company`, `admin` | None | **P2:** No pagination |
| `PATCH` | `/:id/status` | `applicationController.updateApplicationStatus` | `protect` | `company`, `admin` | `updateStatusSchema` | **P2:** Missing `job` null-check; unconstrained status transitions |
| `GET` | `/:id` | `applicationController.getApplication` | `protect` | Any | None | **P0:** `isCompanyOwner` always `false` due to populated `company` |
