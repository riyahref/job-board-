# Job Board API 🚀

A production-grade REST API powering a multi-role job board platform where companies post jobs and candidates apply. Built with Node.js, Express.js, and MongoDB following industry best practices.

[![CI/CD Pipeline](https://github.com/riyahref/job-board-/actions/workflows/deploy.yml/badge.svg)](https://github.com/riyahref/job-board-/actions/workflows/deploy.yml)
![Node.js](https://img.shields.io/badge/Node.js-22-green)
![Express](https://img.shields.io/badge/Express-5.x-blue)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-green)
![Docker](https://img.shields.io/badge/Docker-Containerized-blue)
![License](https://img.shields.io/badge/License-MIT-yellow)

---

## 🌐 Live Demo

**API Base URL:** `job-board-production-49d8.up.railway.app`

**Health Check:** `GET /health`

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
- **Security Hardening** — Helmet headers, NoSQL injection sanitization, rate limits shared by all instances
- **Structured Logging** — Winston JSON logging with log levels and rotating file transports
- **Containerized** — Docker + Docker Compose for consistent environments
- **CI/CD Pipeline** — GitHub Actions auto-tests and deploys on every push to main

---

## 🧠 AI Features

Rule-based and explainable. No data is sent to an outside AI provider.

- **Skill analysis** of resumes, with the line each skill was found in
- **Compatibility estimate** between a resume and a job, requirement by requirement
- **Career gap analysis** against a job or a target role
- **Recommended jobs** for a candidate, with the reasons
- **Job search in plain words**, with keyword fallback
- **Talent search** over a company's own applicants and candidates who opted in

Scores are decision support, not a hiring probability. Start with
[`docs/phase-4/PHASE_4_COMPLETION_REPORT.md`](docs/phase-4/PHASE_4_COMPLETION_REPORT.md)
and the later audit in [`docs/phase-4.9/`](docs/phase-4.9/PHASE_4_9_COMPLETION_REPORT.md).

Docker Compose runs the AI queue in its own container (`worker.js`). Elsewhere the API runs it, unless
`AI_WORKER_MODE=separate` is set and `node worker.js` runs beside it.

```bash
npm test              # API tests with mocks
npm run test:live     # real MongoDB, Redis and AI service, see tests/live
npm run ai:reindex    # count missing analyses; add -- --apply to queue them
```

---

## 🛠 Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Runtime | Node.js 22 | Server-side JavaScript |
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
| Logging | Winston | Structured logging with request ids |
| Containerization | Docker + Compose | Environment consistency |
| Deployment | Railway | Cloud hosting |
| CI/CD | GitHub Actions | Automated testing and deployment |

---

## 🏗 Architecture

```
┌─────────────────────────────────────────────────────┐
│                   Client Request                     │
└─────────────────────┬───────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────┐
│                  Express App                         │
│  Helmet → CORS → Body Parser → Sanitizer → Logging  │
└─────────────────────┬───────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────┐
│                Rate Limiter                          │
│   (per account or address, counted in Redis)         │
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

- Node.js 22.12+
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

# Create the first administrator (registration cannot)
ADMIN_PASSWORD='choose-one' node scripts/create-admin.js you@example.com "Your Name"
```

### Using Docker

```bash
# Start all services, then open http://localhost:3000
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

# AI service
AI_SERVICE_URL=http://localhost:8000
AI_INTERNAL_SECRET=a-long-random-value
```

---

## 📡 API Endpoints

All routes, roles and rules: [`docs/product-completion/API.md`](docs/product-completion/API.md). A test keeps that list complete.

```
GET /api/v1/jobs?search=React&jobType=full-time&city=Bangalore&minSalary=50000&page=1&limit=10
```

Status of the product, test evidence and known gaps: [`IMPLEMENTATION_AND_GATE_REPORT.md`](docs/product-completion/IMPLEMENTATION_AND_GATE_REPORT.md). Running the tests: [`TESTING.md`](docs/product-completion/TESTING.md).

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

**Services:** `frontend` (port 3000), `api` (port 5000), `ai-worker`, `ai-service`, `mongo`, `redis`. Only the first two can be reached from outside.

---

## ⚙️ CI/CD

GitHub Actions pipeline runs on every push to `main`:

```
Push to main
     ↓
Run API tests, linter, production audit
     ↓
Deploy to Railway (only if these pass)
     ↓
Live URL updated automatically
```

---

## 📁 Project Structure

```
job-board-api/
├── server.js, worker.js   # API, and the AI worker as its own process
├── src/                   # config, routes, validators, middleware, controllers,
│                          # services, queues, models, utils
├── frontend/              # React interface
├── ai-service/            # FastAPI service: parsing, matching, search, evaluation
├── scripts/               # create-admin, AI reindexing
├── tests/                 # unit, integration (mocks), live, e2e (browser)
└── docs/
```

---

## 🔒 Security Features

- **Helmet** — Sets 14 secure HTTP headers automatically
- **NoSQL Injection Protection** — Custom sanitizer strips `$` and `.` operators
- **Rate Limiting** — in 15 minutes: 600 requests per account, 300 per address, 10 failed logins per address and 20 per account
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