# Job Board API 🚀

A production-grade REST API powering a multi-role job board platform where companies post jobs and candidates apply. Built with Node.js, Express.js, and MongoDB following industry best practices.

[![CI/CD Pipeline](https://github.com/riyahref/job-board-/actions/workflows/deploy.yml/badge.svg)](https://github.com/riyahref/job-board-/actions/workflows/deploy.yml)
![Node.js](https://img.shields.io/badge/Node.js-20-green)
![Express](https://img.shields.io/badge/Express-5.x-blue)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-green)
![Docker](https://img.shields.io/badge/Docker-Containerized-blue)
![License](https://img.shields.io/badge/License-MIT-yellow)

---

## 🌐 Live Demo

The Railway deployment is currently offline. Run it locally with Docker (see **Getting Started** below); the health check is `GET /health`.

---

## 📋 Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [API Endpoints](#api-endpoints)
- [Authentication](#authentication)
- [Docker](#docker)
- [CI/CD](#cicd)
- [Project Structure](#project-structure)

---

## ✨ Features

- **Multi-Role Authentication** — JWT-based auth with 4-layer token verification for Admin, Company, and Candidate roles
- **Role-Based Access Control** — Custom Express middleware enforcing resource-level permissions
- **Job Management** — Full CRUD with text search, filters (location, salary, type), and pagination
- **Application System** — Candidates apply with PDF resumes; companies track application status
- **File Uploads** — Resume PDF upload via Multer with MIME validation and Cloudinary CDN storage
- **Redis Caching** — Cache-aside pattern for job listings with TTL-based invalidation
- **Background Jobs** — node-cron auto-expires jobs past their deadline daily at midnight
- **Email Notifications** — Nodemailer sends confirmation and status update emails to candidates
- **Security Hardening** — Helmet headers, NoSQL injection sanitization, rate limiting (10 auth attempts/15min)
- **Structured Logging** — Winston JSON logging with log levels and rotating file transports
- **Containerized** — Docker + Docker Compose for consistent environments
- **CI/CD Pipeline** — GitHub Actions lints, checks syntax and module loading, then deploys on every push to main

---

## 🛠 Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Runtime | Node.js 20 | Server-side JavaScript |
| Framework | Express.js | HTTP routing and middleware |
| Database | MongoDB Atlas | Primary data store |
| ODM | Mongoose | Schema validation and hooks |
| Cache | Redis | Job listing caching |
| Auth | JWT + bcrypt | Stateless authentication |
| Validation | Joi | Request input validation |
| File Storage | Cloudinary | Resume PDF CDN storage |
| File Upload | Multer | Multipart form handling |
| Email | Nodemailer | SMTP email notifications |
| Scheduling | node-cron | Background job scheduling |
| Security | Helmet + custom sanitizer | HTTP security headers |
| Logging | Winston + Morgan | Structured production logging |
| Containerization | Docker + Compose | Environment consistency |
| Deployment | Railway | Cloud hosting |
| CI/CD | GitHub Actions | Lint + build checks and deployment |

---

## 🏗 Architecture

```
┌─────────────────────────────────────────────────────┐
│                   Client Request                     │
└─────────────────────┬───────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────┐
│                  Express App                         │
│  Helmet → CORS → Body Parser → Sanitizer → Morgan   │
└─────────────────────┬───────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────┐
│                Rate Limiter                          │
│         (100 req/15min global, 10 auth)              │
└─────────────────────┬───────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────┐
│                   Router                             │
│     /auth  /companies  /jobs  /applications          │
└─────────────────────┬───────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────┐
│              Middleware Chain                        │
│   Auth (JWT) → Authorize (RBAC) → Validate (Joi)    │
└─────────────────────┬───────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────┐
│                  Controller                          │
│              Business Logic Layer                    │
└──────────┬──────────────────────┬───────────────────┘
           │                      │
┌──────────▼──────┐    ┌──────────▼──────────────────┐
│    MongoDB      │    │         Redis Cache          │
│  (Mongoose ODM) │    │    (TTL-based cache-aside)   │
└─────────────────┘    └─────────────────────────────┘
```

---

## 🚀 Getting Started

### Prerequisites

- Node.js 20+
- MongoDB Atlas account
- Redis instance (Redis Cloud or Docker)
- Cloudinary account

### Local Development

```bash
# Clone the repository
git clone https://github.com/riyahref/job-board-.git
cd job-board-

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Fill in your values in .env

# Start development server
npm run dev
```

### Using Docker

```bash
# Start all services (API + Redis)
docker compose up --build

# Run in background
docker compose up -d

# Stop all services
docker compose down
```

---

## 🔐 Environment Variables

Create a `.env` file based on `.env.example`:

```env
# Server
NODE_ENV=development
PORT=5000

# Database
MONGO_URI=mongodb+srv://username:password@cluster.mongodb.net/job-board-api

# JWT
JWT_SECRET=your-super-secret-key
JWT_EXPIRES_IN=7d

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Email
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your@gmail.com
EMAIL_PASS=your_app_password
EMAIL_FROM=Job Board API <your@gmail.com>

# Redis
REDIS_URL=rediss://default:password@host:port
```

---

## 📡 API Endpoints

### Auth
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/api/v1/auth/register` | Public | Register new user |
| POST | `/api/v1/auth/login` | Public | Login and get token |
| POST | `/api/v1/auth/logout` | Public | Logout |
| GET | `/api/v1/auth/me` | Protected | Get current user |

### Companies
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/api/v1/companies` | Public | List all companies |
| GET | `/api/v1/companies/:id` | Public | Get single company |
| POST | `/api/v1/companies` | Company | Create company profile |
| PATCH | `/api/v1/companies/:id` | Company/Admin | Update company |
| DELETE | `/api/v1/companies/:id` | Company/Admin | Delete company |

### Jobs
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/api/v1/jobs` | Public | List jobs with filters |
| GET | `/api/v1/jobs/:id` | Public | Get single job |
| POST | `/api/v1/jobs` | Company | Create job posting |
| PATCH | `/api/v1/jobs/:id` | Company/Admin | Update job |
| DELETE | `/api/v1/jobs/:id` | Company/Admin | Delete job |

**Job Filters:**
```
GET /api/v1/jobs?search=React&jobType=full-time&city=Bangalore&minSalary=50000&page=1&limit=10
```

### Applications
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/api/v1/applications/job/:id` | Candidate | Apply to job (PDF upload) |
| GET | `/api/v1/applications/my` | Candidate | My applications |
| GET | `/api/v1/applications/job/:jobId` | Company | Applications for job |
| GET | `/api/v1/applications/company` | Company | All company applications |
| PATCH | `/api/v1/applications/:id/status` | Company | Update status |
| DELETE | `/api/v1/applications/:id/withdraw` | Candidate | Withdraw application |

---

## 🔑 Authentication

All protected routes require a Bearer token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

### User Roles

| Role | Capabilities |
|------|-------------|
| **Admin** | Full system access — manage all users, companies, jobs, applications |
| **Company** | Create company profile, post jobs, view and manage applications |
| **Candidate** | Browse jobs, apply with resume PDF, track application status |

### Token Verification (4-Layer Security)

1. Token exists in Authorization header
2. Token signature is valid and not expired
3. User still exists in database
4. Password not changed after token was issued

---

## 🐳 Docker

```bash
# Build and start
docker compose up --build

# View logs
docker compose logs -f api

# Stop
docker compose down
```

**Services:**
- `api` — Node.js application on port 5000
- `redis` — Redis cache on port 6379

---

## ⚙️ CI/CD

GitHub Actions pipeline runs on every push to `main`:

```
Push to main
     ↓
Checks
  → Install dependencies
  → Lint (ESLint)
  → Check syntax errors
  → Verify all modules load
     ↓
Deploy to Railway (only if checks pass)
     ↓
Live URL updated automatically
```

---

## 📁 Project Structure

```
job-board-api/
├── src/
│   ├── config/
│   │   ├── db.js              # MongoDB connection
│   │   ├── redis.js           # Redis connection
│   │   └── cloudinary.js      # Cloudinary config
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── companyController.js
│   │   ├── jobController.js
│   │   └── applicationController.js
│   ├── middleware/
│   │   ├── auth.js            # JWT verification
│   │   ├── authorize.js       # RBAC
│   │   ├── cache.js           # Redis caching
│   │   ├── errorHandler.js    # Global error handler
│   │   ├── ratelimiter.js     # Rate limiting
│   │   ├── upload.js          # Multer + Cloudinary
│   │   └── validate.js        # Joi validation
│   ├── models/
│   │   ├── User.js
│   │   ├── Company.js
│   │   ├── Job.js
│   │   └── Application.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── companyRoutes.js
│   │   ├── jobRoutes.js
│   │   └── applicationRoutes.js
│   ├── utils/
│   │   ├── AppError.js        # Custom error class
│   │   ├── catchAsync.js      # Async wrapper
│   │   ├── cronJobs.js        # Background jobs
│   │   ├── email.js           # Email utility
│   │   ├── jwt.js             # JWT utility
│   │   ├── logger.js          # Winston logger
│   │   └── response.js        # Response formatter
│   ├── validators/
│   │   ├── authValidator.js
│   │   ├── companyValidator.js
│   │   ├── jobValidator.js
│   │   └── applicationValidator.js
│   └── app.js                 # Express app setup
├── logs/                      # Winston log files
├── .github/
│   └── workflows/
│       └── deploy.yml         # CI/CD pipeline
├── .env.example
├── .dockerignore
├── docker-compose.yml
├── Dockerfile
├── package.json
└── server.js                  # Entry point
```

---

## 🔒 Security Features

- **Helmet** — Sets 14 secure HTTP headers automatically
- **NoSQL Injection Protection** — Custom sanitizer strips `$` and `.` operators
- **Rate Limiting** — 100 req/15min global, 10 req/15min on auth routes
- **CORS** — Configured with allowed origins and methods
- **bcrypt** — Password hashing with cost factor 12
- **JWT** — Stateless authentication with expiry and rotation support
- **select: false** — Passwords never returned in API responses

---

## 📊 Key Design Decisions

**Why JWT over sessions?**
Stateless — scales horizontally without shared session storage.

**Why MongoDB over SQL?**
Flexible schema fits job board data well; text indexes enable full-text search across title, description, and skills.

**Why Redis caching?**
Job listings are read-heavy. Cache-aside pattern reduces MongoDB load; TTL ensures data freshness.

**Why compound unique index on applications?**
Enforces one-application-per-job-per-candidate at the database level, preventing race conditions.

**Why node-cron for job expiry?**
Atomic `updateMany` with `$set` closes expired jobs without manual intervention.

---

## 👩‍💻 Author

**Riya Panjwani** — Backend Developer

- GitHub: [@riyahref](https://github.com/riyahref)

---

## 📄 License

This project is licensed under the MIT License.