# HireLens — Master Technical Requirements Document

HIRELENS

AI-Powered Recruitment & Talent Intelligence Platform

TECHNICAL REQUIREMENTS DOCUMENT

Version 1.0  |  Status: Proposed — Pre-Implementation  |  18 December 2026

## Document Control

| Field | Value |
| --- | --- |
| Product | HireLens |
| Category | AI-powered recruitment and talent intelligence |
| Version | 1.0 |
| Status | Proposed — Pre-Implementation |
| Primary engineering pillars | Generative AI, backend engineering, DevOps |
| Architecture direction | Modular monolith + independently deployable Python AI service |
| Implementation approach | Incremental, test-driven, production-oriented |

## 1. Product Vision

HireLens is an AI-powered recruitment and talent intelligence platform connecting candidates, recruiters, and administrators through intelligent hiring workflows. It combines recruitment management with resume intelligence, semantic job matching, skill-gap analysis, candidate insights, and recruitment analytics.

The project is intended to demonstrate practical Generative AI engineering alongside production-grade backend architecture, security, testing, deployment, and operations.

### 1.1 Core Objectives

1. Build complete candidate, recruiter, and administrator workflows.
1. Develop an explainable resume-to-job matching system.
1. Implement a GenAI pipeline involving document processing, embeddings, LLM analysis, validation, and evaluation.
1. Build a secure, maintainable backend with clear domain boundaries.
1. Establish CI/CD, monitoring, deployment, backup, and recovery practices.
1. Measure AI quality, latency, cost, and operational reliability.
### 1.2 Engineering Principles

- Start with a modular monolith; avoid premature microservices.
- Use asynchronous processing for expensive and long-running work.
- Make AI recommendations explainable and reviewable.
- Keep human decision-makers authoritative in hiring workflows.
- Treat security, observability, and testing as foundational requirements.
- Do not claim features are production-ready without test evidence.
## 2. Product Scope

### 2.1 User Roles

| Role | Capabilities |
| --- | --- |
| Candidate | Register, manage profile and resume versions, search jobs, receive recommendations, inspect match explanations, apply, track applications, review skill gaps, prepare for interviews. |
| Recruiter | Manage company and job listings, review applications, inspect candidate profiles and AI insights, add notes, update stages, schedule interviews, view hiring analytics. |
| Administrator | Manage users and companies, verify organizations, moderate listings, inspect audit logs, manage configuration and platform analytics. |

### 2.2 Product Modules

| Module | Responsibility | Priority |
| --- | --- | --- |
| Authentication & RBAC | Identity, sessions, permissions | P0 |
| Candidate Management | Profiles and resume assets | P0 |
| Recruiter & Company | Organization and recruiter management | P0 |
| Job Management | Job lifecycle and search | P0 |
| Applications | Application workflow and tracking | P0 |
| Resume Intelligence | Parsing and structured extraction | P1 |
| Semantic Matching | Resume-job relevance and evidence | P1 |
| Skill Gap Analysis | Missing skills and recommendations | P1 |
| Notifications | Email and in-app updates | P1 |
| Interview Preparation | Personalized preparation | P2 |
| Recruiter Intelligence | Candidate summaries and insights | P2 |
| Analytics & Fraud Detection | Funnel metrics and suspicious listing signals | P2 |
| Observability | Logs, metrics, traces, alerts | P0 |

Priority definitions: P0 = foundational; P1 = core intelligence and workflow enhancements; P2 = advanced differentiators.

## 3. Technology Stack

| Layer | Proposed Technologies | Notes |
| --- | --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form | Responsive candidate, recruiter, and admin experiences. |
| Core backend | Node.js, Express.js, MongoDB, Mongoose | Existing backend is the starting point; migrate incrementally. |
| Background processing | Redis, BullMQ | Queues, retries, distributed rate limiting, caching. |
| AI service | Python, FastAPI | Independent service for document processing and model orchestration. |
| Vector search | Qdrant | Introduce when embedding retrieval is implemented. |
| Storage | Private object storage / Cloudinary where appropriate | Resume files must not be publicly accessible by default. |
| API documentation | OpenAPI / Swagger | Versioned, testable API contracts. |
| DevOps | Docker, Docker Compose, GitHub Actions, container registry | Reproducible environments and CI/CD. |
| Observability | OpenTelemetry, structured logs, Sentry or equivalent | Tracing, metrics, and error monitoring. |

### 3.1 Architecture Decision

Use a modular monolith for the core recruitment backend and a separately deployable Python AI service. The Node.js backend remains the source of truth for users, jobs, applications, authorization, and business rules. Python owns AI-specific pipelines. This provides meaningful separation without the operational burden of many microservices.

### 3.2 Model Provider Abstraction

- Define provider interfaces for embeddings and LLM generation.
- Support configurable providers and model selection.
- Normalize provider errors and implement timeouts and retries.
- Track model version, prompt version, token usage, latency, and estimated cost.
- Keep all provider credentials server-side.
## 4. High-Level System Architecture

Request flow: React client → API/reverse proxy → Node.js/Express backend → domain modules and infrastructure. The backend persists canonical data in MongoDB, uses Redis/BullMQ for asynchronous work, and stores private files in object storage. AI jobs are processed by workers that call the Python FastAPI service. The AI service performs extraction, embedding generation, retrieval, and LLM analysis, using Qdrant for vector search. Validated results are returned to the backend and persisted before being exposed to authorized dashboards.

### 4.1 Service Responsibilities

| Component | Responsibility |
| --- | --- |
| React frontend | User interaction, dashboards, forms, presentation of AI results. |
| Node.js API | Authentication, authorization, business rules, API contracts, canonical persistence. |
| BullMQ workers | Long-running tasks, retries, scheduling, notification delivery. |
| Python AI service | Resume parsing, OCR orchestration, embeddings, LLM analysis, evaluation. |
| MongoDB | Users, profiles, jobs, applications, task state, AI results, audit records. |
| Redis | Queues, caching, distributed rate limiting. |
| Qdrant | Vector representations and metadata for semantic retrieval. |
| Object storage | Private resume files and generated artifacts. |

## 5. Functional Requirements

### 5.1 Authentication and Authorization

- Candidate and recruiter registration, login, logout, email verification, and password reset.
- Secure password hashing and access/refresh token lifecycle management.
- Refresh-token rotation and revocation; define secure cookie behavior where applicable.
- Role-based and resource-ownership authorization.
- Rate limits on login, registration, password reset, and other sensitive routes.
- Audit events for sensitive administrative and recruitment actions.
- Never trust role or ownership values supplied by the client.
### 5.2 Candidate Management

Candidate profiles include name, email, phone, location, headline, summary, education, experience, skills, projects, certifications, and professional links. Candidates can maintain multiple resume versions and control which version is submitted with an application.

### 5.3 Recruiter and Company Management

- Company registration and verification workflow.
- Recruiter-to-company association and organization-level permissions.
- Job ownership validation and company profile management.
- Verification must be an explicit administrator-only operation.
### 5.4 Job Management

Job records include title, description, responsibilities, required and preferred skills, experience range, salary range, location, employment type, work mode, deadline, company reference, status, and timestamps.

Job lifecycle: DRAFT → PUBLISHED → PAUSED → CLOSED. Enforce authorized state transitions.

### 5.5 Application Management

Application lifecycle: APPLIED → UNDER_REVIEW → SHORTLISTED → INTERVIEW → OFFERED, REJECTED, or WITHDRAWN.

- Validate candidate eligibility and prevent duplicate active applications.
- Store the exact resume version submitted.
- Maintain status history and transition timestamps.
- Support recruiter notes and interview scheduling.
- Send notifications asynchronously.
- Preserve auditability and consistent application/job counters.
## 6. GenAI and AI Intelligence Layer

### 6.1 Resume Intelligence Engine

Objective: convert unstructured resumes into structured candidate profiles that can be searched and analyzed.

Pipeline: upload → file validation → private storage → background job → text extraction/OCR → LLM structured extraction → schema validation → skill normalization → MongoDB persistence → embedding generation → Qdrant indexing.

- Support PDF initially; validate file signature, size, and content.
- Provide OCR fallback for scanned documents.
- Handle failures without losing the original uploaded file.
- Validate model output against strict schemas.
- Extract contact details, education, experience, skills, projects, certifications, technologies, and achievements.
- Preserve source evidence for extracted claims and do not invent missing information.
- Track analysis status, parser version, model version, and prompt version.
### 6.2 Semantic Resume-Job Matching

Generate embeddings for candidate profiles and job requirements, retrieve relevant candidates or jobs, and perform detailed matching analysis. The output must explain its evidence rather than returning only a score.

| Dimension | Expected analysis |
| --- | --- |
| Required skills | Coverage of explicitly required skills. |
| Preferred skills | Coverage of optional or preferred skills. |
| Experience | Relevant demonstrated experience against stated requirements. |
| Projects | Evidence from projects and work samples. |
| Domain relevance | Relevant domain or problem-space experience. |
| Semantic similarity | Contextual similarity between resume and job content. |

Example output fields: overall score, matching skills, missing or unverified skills, relevant project evidence, explanation, confidence, model version, and scoring version. The scoring methodology must be documented and calibrated; it is not an objective measure of candidate quality.

### 6.3 Skill Gap Analyzer

- Identify relevant skills demonstrated in the resume.
- Identify job requirements not found or not sufficiently evidenced.
- Suggest learning topics, portfolio projects, and interview preparation.
- Distinguish a genuinely missing skill from one not detected by parsing.
### 6.4 AI Interview Preparation

- Generate technical, behavioral, and project-based questions from the resume and selected job.
- Provide answer structures and follow-up questions.
- Offer practice feedback while avoiding fabricated claims about candidate experience.
### 6.5 Recruiter AI Assistant

- Summarize candidate profiles and matching evidence.
- Identify missing job requirements and suggest structured interview questions.
- Summarize application trends and help organize review notes.
- Restrict every retrieval and response to data the recruiter is authorized to access.
### 6.6 AI Evaluation and Quality

- Measure extraction accuracy, structured-output validity, skill precision/recall, matching relevance, evidence correctness, and hallucination rate.
- Measure latency, token usage, cost per task, provider failures, and retry rates.
- Maintain a versioned evaluation dataset with consent and privacy controls.
- Run regression evaluations before releasing prompt, model, or scoring changes.
- Test prompt injection, malformed outputs, provider timeouts, and sensitive-data leakage.
### 6.7 AI Safety and Hiring Fairness

- Do not use protected characteristics in ranking or matching.
- Do not infer sensitive personal characteristics from resumes.
- Never automatically reject a candidate based solely on an AI score.
- Show supporting evidence and allow human review.
- Treat resumes and job descriptions as untrusted input; document text cannot override system instructions.
- Minimize personal data sent to external model providers and redact logs.
## 7. Backend Engineering Requirements

### 7.1 Modular Backend Structure

Organize code by business domain. Each module should separate routes, controllers, services, repositories, validators, models, and tests where appropriate. Controllers remain thin; business logic belongs in services.

backend/
  src/
    app.js
    server.js
    config/
    modules/
      auth/ users/ candidates/ recruiters/ companies/
      jobs/ applications/ resumes/ matching/
      notifications/ analytics/ admin/
    infrastructure/
      database/ redis/ queues/ storage/ email/ logging/
    middleware/
    shared/
  tests/
  scripts/
  Dockerfile

### 7.2 Background Processing

Use BullMQ and Redis for resume parsing, embedding generation, matching, notifications, reminders, job expiration, and interview preparation.

- Idempotent handlers and retry policies with exponential backoff.
- Job timeouts, bounded concurrency, and failed-job handling.
- Queue monitoring, correlation IDs, and structured logs.
- Graceful worker shutdown and safe handling of duplicate delivery.
### 7.3 Database Engineering

- Define schema validation, index strategy, unique constraints, and query projections.
- Use pagination and bounded queries for all collection endpoints.
- Use atomic updates or transactions where consistency requires them.
- Define backup, restore, retention, and deletion policies.
- Test application creation/deletion and related counter consistency.
### 7.4 Caching and Search

- Use Redis caching for appropriate public job listings, job details, and company public profiles.
- Define explicit keys, TTLs, and mutation-based invalidation.
- Avoid caching sensitive responses without a security design; avoid Redis KEYS for broad invalidation.
- Start with MongoDB indexes and text search; evaluate OpenSearch/Elasticsearch only when justified by measured requirements.
## 8. API Design

Use versioned REST endpoints under /api/v1. Maintain a consistent response envelope, centralized errors, request validation, pagination metadata, authorization, idempotency where needed, correlation IDs, rate limits, and OpenAPI documentation.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | /api/v1/auth/register | Register account |
| POST | /api/v1/auth/login | Authenticate |
| POST | /api/v1/auth/refresh | Refresh session |
| POST | /api/v1/auth/logout | Revoke session |
| GET | /api/v1/jobs | Search jobs |
| POST | /api/v1/jobs | Create job |
| GET | /api/v1/applications | List authorized applications |
| POST | /api/v1/applications | Apply for job |
| POST | /api/v1/resumes | Upload resume |
| POST | /api/v1/resumes/{id}/analyze | Start analysis |
| POST | /api/v1/ai/matches | Request match analysis |
| GET | /api/v1/ai/jobs/{id} | Check AI task status |
| GET | /api/v1/analytics/recruitment | Recruitment analytics |

## 9. Database Design

| Collection | Purpose |
| --- | --- |
| users | Authentication and account data |
| candidateProfiles | Candidate-specific information |
| recruiterProfiles | Recruiter-specific information |
| companies | Company information and verification |
| jobs | Job listings and lifecycle |
| applications | Candidate applications and status history |
| resumeAssets | Private file metadata and version references |
| resumeAnalyses | Structured extraction results and versions |
| matchResults | Matching results and evidence |
| aiTasks | AI processing status and metadata |
| notifications | In-app notification records |
| interviews | Interview scheduling |
| auditLogs | Sensitive action history |
| recruiterNotes | Internal candidate review notes |

### 9.1 Data Integrity Rules

- A user is associated with the permitted profile type for their role.
- A company can have multiple authorized recruiters.
- Applications reference the exact submitted resume version.
- Resume analyses and match results retain model/prompt/scoring versions.
- Prevent duplicate active applications with appropriate unique constraints.
- Validate ownership on every read and mutation.
- Define soft-delete, archival, retention, and personal-data deletion behavior.
## 10. DevOps and Infrastructure

### 10.1 Containerization

Containerize frontend, backend, worker, AI service, MongoDB (local/testing), Redis, and Qdrant. Use multi-stage builds, pinned dependencies, non-root users, health checks, environment configuration, minimal runtime images, and no secrets in images.

### 10.2 Local Development

Provide Docker Compose profiles for local development and testing. A new developer should be able to reproduce the environment from documented setup instructions.

### 10.3 CI/CD Pipeline

1. Install dependencies.
1. Run linting, formatting, and static analysis.
1. Run unit tests.
1. Run integration tests using disposable dependencies.
1. Run security, dependency, and secret scans.
1. Build and validate Docker images.
1. Deploy to staging.
1. Run smoke tests and health verification.
1. Require production approval where appropriate.
1. Deploy and verify; retain a tested rollback path.
### 10.4 Environments and Secrets

- Maintain local, testing, staging, and production environments.
- Provide .env.example and startup-time environment validation.
- Use secret storage and rotation; never commit credentials.
- Use separate service credentials and restricted database access.
### 10.5 Observability

- Structured JSON logs and request correlation IDs.
- Distributed traces and API latency/error metrics.
- Queue depth, waiting time, and processing metrics.
- Database and Redis health metrics.
- AI latency, provider failure, token, and cost metrics.
- Error tracking and actionable alerts.
Track API error rate and P95 latency, queue waiting time, resume processing success, AI task failure rate, matching latency, and dependency availability.

### 10.6 Reliability and Recovery

- Document MongoDB backup frequency and verify restore procedures.
- Define Redis persistence requirements and Qdrant backup/re-indexing strategy.
- Define object-storage lifecycle and resume retention.
- Implement graceful shutdown, liveness/readiness probes, and bounded shutdown timeouts.
- Document dependency failure behavior, rollback, and incident response.
## 11. Security and Privacy

### 11.1 Application Security

- Secure password hashing, authentication, resource-level authorization, and input validation.
- Protect against NoSQL injection, XSS, CSRF where applicable, and unsafe CORS.
- Use rate limits, security headers, request size limits, and secure file upload validation.
- Return safe errors and keep secrets out of logs and source control.
### 11.2 Resume and AI Security

- Treat uploaded files and extracted text as untrusted input.
- Validate actual file content, not only client-provided MIME types.
- Keep resumes private and use authorized, time-limited access.
- Authenticate internal AI service calls.
- Restrict AI retrieval to authorized candidate and job data.
- Validate model outputs and defend against prompt injection.
- Minimize personal data sent to external providers.
### 11.3 Privacy

- Define consent for resume processing and external AI processing.
- Define retention and deletion policies for resumes and derived data.
- Restrict recruiters to applications and companies they are authorized to access.
- Document provider data handling and user-facing privacy disclosures.
## 12. Testing Strategy

| Layer | Required tests |
| --- | --- |
| Backend | Unit and integration tests, RBAC, ownership, lifecycle, data consistency, queues, cache invalidation. |
| Frontend | Component tests, form validation, authentication, candidate/recruiter workflows, end-to-end tests. |
| AI | Extraction quality, schema validation, embedding pipeline, relevance, evidence, prompt injection, provider failures, cost/latency. |
| Performance | API load, concurrent applications/uploads, queue throughput, database query performance, search latency. |
| Security | Authorization boundaries, upload validation, secrets, dependency scans, sensitive-data exposure. |

A service starting successfully is not sufficient evidence of production readiness. Each release must include test evidence and a review of relevant failure scenarios.

## 13. Frontend Product Requirements

| Experience | Key screens and capabilities |
| --- | --- |
| Candidate dashboard | Profile completion, resume management, recommended jobs, match insights, application tracking, skill-gap analysis, interview preparation. |
| Recruiter dashboard | Hiring overview, active jobs, candidate pipeline, application review, AI insights, interview scheduling, analytics. |
| Admin dashboard | Platform overview, user management, company verification, job moderation, audit history, operational indicators. |

- Responsive desktop and mobile layouts.
- Accessible components and consistent design tokens.
- Clear loading, error, empty, and success states.
- Distinguish AI-generated suggestions from verified facts.
- Do not display fabricated statistics, testimonials, or fake production activity.
## 14. Non-Functional Requirements

| Area | Requirement |
| --- | --- |
| Availability | Health and readiness monitoring; defined service objectives. |
| Scalability | Horizontal scaling for stateless APIs and workers. |
| Performance | Pagination, indexing, bounded queries, and measured latency targets. |
| Security | RBAC, private uploads, secret management, and auditability. |
| Reliability | Retries, idempotency, graceful shutdown, and recovery. |
| Maintainability | Domain modules, clear interfaces, and architecture decisions. |
| Observability | Logs, metrics, traces, and alerts. |
| AI quality | Versioned evaluation, evidence-based outputs, and cost controls. |
| Privacy | Controlled access, consent, retention, and deletion. |
| Documentation | Architecture, API, deployment, security, and operations guides. |

Numeric SLOs and performance targets must be established from representative load tests rather than guessed in advance.

## 15. Implementation Roadmap

### Phase 0 — Repository and Architecture Baseline

Work: Audit existing code and dependencies; map current APIs; identify reusable modules; document current/target architecture; define ADRs, coding standards, backlog, and acceptance criteria.

Deliverables: Architecture documentation, migration plan, ADRs, prioritized backlog.

Exit criteria: Existing behavior is understood and breaking changes are documented.

### Phase 1 — Backend Production Foundation

Work: Resolve P0 audit issues; fix ownership and authorization; remove duplicate controller definitions and data leaks; correct logout/revocation and verification controls; ensure counter consistency; harden validation, cache, uploads, lifecycle, logging, tests, and OpenAPI.

Deliverables: Hardened backend, tests, API docs, security checklist, updated architecture.

Exit criteria: Critical correctness and authorization tests pass; CI is green; no known P0 issue remains.

### Phase 2 — Recruitment Product Foundation

Work: Build React experience, authentication, candidate profiles, recruiter/company dashboards, jobs, application lifecycle, status history, notes, notifications, admin verification, and responsive layouts.

Deliverables: Full-stack recruitment platform and end-to-end tests.

Exit criteria: Candidate, recruiter, and admin workflows work with enforced authorization.

### Phase 3 — AI Resume Intelligence

Work: Create FastAPI service and internal authentication; implement PDF extraction/OCR, structured schemas, output validation, skill normalization, versioned analysis, provider abstraction, task monitoring, and evaluation dataset.

Deliverables: Independent AI service, resume parser, background pipeline, evaluation report.

Exit criteria: Representative resumes produce validated outputs; failures are safe and retryable; quality is measured.

### Phase 4 — Semantic Matching and Skill Intelligence

Work: Set up Qdrant; generate embeddings; index profiles and jobs; implement retrieval, explainable match analysis, skill-gap analysis, dashboards, relevance evaluation, and privacy tests.

Deliverables: Semantic matching engine, explainable reports, skill-gap analyzer.

Exit criteria: Evidence is present, versions are tracked, access is restricted, and AI scores do not automatically reject candidates.

### Phase 5 — Advanced GenAI Features

Work: Add interview preparation, recruiter assistant, profile summaries, recommendation improvements, prompt versioning, regression evaluation, cost controls, and provider fallback.

Deliverables: Interview preparation and recruiter assistant.

Exit criteria: Outputs are validated; AI failures do not break core workflows; cost and latency are measurable.

### Phase 6 — DevOps and Production Engineering

Work: Harden containers; configure CI/CD, environments, scanning, observability, alerts, backups, restore tests, load tests, and incident/rollback procedures.

Deliverables: Reproducible builds, deployment pipeline, monitoring, recovery documentation, readiness report.

Exit criteria: Staging smoke tests pass; health checks work; restore and rollback are tested.

### Phase 7 — Advanced Intelligence and Differentiation

Work: Add job fraud/anomaly detection, funnel analytics, improved search, interview scheduling automation, application trends, and recruiter productivity insights where justified.

Deliverables: Fraud detection prototype, analytics, performance report, portfolio documentation.

Exit criteria: New capabilities have measurable quality criteria without degrading reliability.

## 16. Target Repository Structure

hirelens/
  frontend/
    src/ (app, components, features, hooks, services, types, utils)
    tests/
  backend/
    src/ (modules, infrastructure, middleware, config, shared)
    tests/
  ai-service/
    app/ (api, core, pipelines, providers, schemas, embeddings, evaluation, tests)
    datasets/
  infrastructure/
    docker/
    compose/
    monitoring/
    scripts/
    deployment/
  docs/
    architecture/
    api/
    adr/
    implementation/
    security/
    ai/
    operations/
  .github/workflows/
  docker-compose.yml
  .env.example
  README.md
  LICENSE

This is the target state, not a mandate to move everything immediately. Migrate incrementally and protect existing behavior with tests.

## 17. Required Documentation

| Document | Purpose |
| --- | --- |
| TRD.md | Master technical requirements |
| architecture.md | System architecture and boundaries |
| API.md / OpenAPI | API contracts |
| DATABASE_SCHEMA.md | Collections, indexes, relationships |
| AI_ARCHITECTURE.md | GenAI pipelines and model strategy |
| AI_EVALUATION.md | Evaluation methodology and results |
| SECURITY.md | Security and privacy requirements |
| DEPLOYMENT.md | Environment and deployment instructions |
| OPERATIONS.md | Monitoring, backup, incident procedures |
| TESTING.md | Testing strategy |
| CONTRIBUTING.md | Development conventions |
| CHANGELOG.md | Version history |
| docs/adr/ | Architecture decision records |

Each phase must produce an implementation report listing scope, changed files, decisions, tests and results, limitations, security considerations, remaining work, and an explicit acceptance decision.

## 18. Definition of Done

1. Requirements and acceptance criteria are implemented.
1. Input validation and authorization are present.
1. Error handling and relevant operational visibility exist.
1. Unit and relevant integration tests pass.
1. Documentation is updated.
1. No secrets are committed.
1. CI passes and relevant failure scenarios are tested.
1. The feature is demonstrated with reproducible evidence.
AI-specific completion additionally requires structured-output validation, prompt/model version tracking, evaluation evidence, retry handling, cost/latency tracking, and privacy/prompt-injection checks.

## 19. Final Engineering Success Criteria

| Pillar | Evidence of completion |
| --- | --- |
| Generative AI | Resume intelligence, embeddings, semantic retrieval, explainable matching, structured outputs, prompt/model versioning, evaluation, cost/latency monitoring. |
| Backend | Secure authentication and RBAC, modular architecture, reliable data operations, asynchronous jobs, caching/search, API docs, comprehensive tests. |
| DevOps | Reproducible Docker environments, automated CI/CD, separated environments, health checks, monitoring, backups, recovery, rollback. |
| Product | Complete candidate/recruiter/admin workflows, responsive UI, clear AI explanations, secure resume handling. |

The objective is not the largest possible feature list. It is a system where each major engineering decision can be explained, implemented, tested, and demonstrated.

## 20. Scope and Execution Rules

1. Do not rewrite the existing repository blindly.
1. Preserve working functionality unless a documented migration requires a change.
1. Resolve production-readiness audit issues before complex AI expansion.
1. Do not introduce microservices without a demonstrated need.
1. Prefer deterministic code over LLMs for tasks that can be handled reliably without a model.
1. Introduce Qdrant when the embedding and retrieval use case is ready.
1. Keep AI provider credentials server-side.
1. Never expose private resumes through public URLs.
1. Never claim an untested feature is production-ready.
1. Complete each phase with test evidence and an explicit acceptance review.
## Appendix A — Relationship to Existing Repository

The existing job-board repository is the starting point. The current-state audit identified backend correctness, authorization, privacy, caching, validation, lifecycle, CI, Docker, and documentation gaps. Phase 0 and Phase 1 must reconcile the repository with the existing production-readiness audit before broad feature development. The target structure in this TRD is a migration destination, not a reason to discard working code.

The prior audit was a static source review; it did not establish runtime, deployment, browser, database, or production behavior. Those areas must be verified during implementation.
