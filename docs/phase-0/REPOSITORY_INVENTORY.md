# Repository Inventory — HireLens (`job-board-api`)

**Date:** 2026-12-18  
**Branch:** `main` (up to date with `origin/main`)  
**Untracked Files:** `HireLens_Implementation_Plan.md`, `HireLens_Master_TRD.docx`  
**Missing Referenced File:** `docs/PRODUCTION_READINESS_AUDIT.md` (not present in repository)

---

## 1. Root & Configuration Files

| File | Purpose | Status |
|---|---|---|
| `server.js` | Application entry point; loads `.env`, connects MongoDB & Redis, starts cron jobs, listens on `PORT`, handles `unhandledRejection` and `SIGTERM` | VERIFIED |
| `package.json` | Project metadata, scripts (`start`, `dev`, `lint`), Node `>=18.0.0`, 17 runtime dependencies, 2 devDependencies (`eslint`, `nodemon`) | VERIFIED |
| `package-lock.json` | Dependency lockfile (110,769 bytes) | VERIFIED |
| `.env.example` | Environment variable template (missing `REDIS_URL`, `REDIS_PASSWORD`, `EMAIL_FROM`, `CLIENT_URL`) | VERIFIED |
| `.env` | Local environment file (not inspected for secrets) | VERIFIED |
| `Dockerfile` | `node:20-alpine`, `npm install --production`, runs as root, exposes 5000 | VERIFIED |
| `docker-compose.yml` | Defines `api` and `redis` (`redis:alpine`) services; no MongoDB service | VERIFIED |
| `.github/workflows/deploy.yml` | CI/CD workflow: syntax check + `require('./src/app')` + Railway deploy on `main` | VERIFIED |
| `README.md` | Project documentation (14,910 bytes) | VERIFIED |
| `HireLens_Implementation_Plan.md` | Untracked official HireLens implementation plan (917 lines) | VERIFIED |

---

## 2. Backend Source Inventory (`src/`)

### 2.1 Application Setup & Config
- `src/app.js`: Express 5 app with `helmet()`, `cors()`, `express.json({ limit: '10kb' })`, custom NoSQL sanitizer, `morgan` → `winston`, `/health` endpoint, `/api` rate limiter, 4 route groups under `/api/v1/*`, 404 handler, global `errorHandler`.
- `src/config/db.js`: Mongoose connection to `MONGO_URI` with `disconnected`/`reconnected` listeners; exits process on initial failure.
- `src/config/redis.js`: `ioredis` client supporting `REDIS_URL` (with `tls: { rejectUnauthorized: false }`) or `REDIS_HOST`/`REDIS_PORT`/`REDIS_PASSWORD`, `lazyConnect: true`, max 3 retries.
- `src/config/cloudinary.js`: `cloudinary.v2` configuration from `CLOUDINARY_*` env vars.

### 2.2 Models (`src/models/`)
- `src/models/User.js`: `name`, `email` (unique), `password` (`select: false`, bcryptjs cost 12), `role` (`admin`, `company`, `candidate`), `skills`, `bio`, `resumeUrl`, `isActive`, `passwordChangedAt`, `passwordResetToken`, `passwordResetExpires`. Virtual: `isProfileComplete`.
- `src/models/Company.js`: `user` (unique ref `User`), `name`, `description`, `industry` (enum), `size` (enum), `website`, `location`, `logoUrl`, `isVerified` (boolean, default `false`). Indexes on `industry`, `isVerified`, text index on `name`.
- `src/models/Job.js`: `company` (ref `Company`), `postedBy` (ref `User`), `title`, `description`, `requirements`, `skills`, `jobType`, `experienceLevel`, `salary`, `location`, `applicationDeadline` (future validator), `status` (`active`, `closed`, `draft`), `totalApplications`. Text index on `title`, `description`, `skills`.
- `src/models/Application.js`: `job`, `candidate`, `company`, `resumeUrl`, `coverLetter`, `status` (`pending`, `reviewed`, `accepted`, `rejected`), `companyNotes` (`select: false`), `statusUpdatedAt`. Unique compound index `{ job: 1, candidate: 1 }`.

### 2.3 Routes & Controllers
- `src/routes/authRoutes.js` → `src/controllers/authController.js`: `register`, `login`, `logout`, `getMe`.
- `src/routes/companyRoutes.js` → `src/controllers/companyController.js`: `getAllCompanies`, `getCompany`, `getMyCompany`, `createCompany`, `updateCompany`, `deleteCompany`.
- `src/routes/jobRoutes.js` → `src/controllers/jobController.js`: `getAllJobs`, `getJob`, `getCompanyJobs`, `getMyJobs`, `createJob`, `updateJob`, `deleteJob`.
- `src/routes/applicationRoutes.js` → `src/controllers/applicationController.js`: `getMyApplications`, `applyToJob` (defined twice!), `withdrawApplication`, `getCompanyApplications`, `getJobApplications`, `updateApplicationStatus`, `getApplication`.

### 2.4 Middleware (`src/middleware/`)
- `auth.js`: `protect` — verifies Bearer JWT, checks user exists and `passwordChangedAfter`.
- `authorize.js`: `authorize(...roles)` — role-based access check.
- `cache.js`: `cache(ttlSeconds)` and `invalidateCache(patterns)` using `redis.keys()`.
- `errorHandler.js`: Converts Mongoose `CastError`, `11000`, `ValidationError`, and JWT errors into `AppError` responses.
- `rateLimiter.js`: `apiLimiter` (100 req / 15m) and `authLimiter` (10 req / 15m) using in-memory store.
- `upload.js`: `multer` + `CloudinaryStorage` (`folder: 'job-board-resumes'`, `resource_type: 'raw'`, PDF mimetype check, 5MB limit).
- `validate.js`: Joi body validator with `abortEarly: false, stripUnknown: true`.

### 2.5 Utilities & Validators
- `src/utils/`: `AppError.js`, `catchAsync.js`, `cronJobs.js` (daily midnight job expiry), `email.js` (Nodemailer HTML templates), `jwt.js`, `logger.js` (Winston console + `logs/`), `response.js` (`sendSuccess`, `sendError`).
- `src/validators/`: `authValidators.js`, `companyValidator.js`, `jobValidator.js`, `applicationValidator.js`.

### 2.6 Testing
- **No test files exist** in the repository (`test` script is not defined in `package.json`).
