# HireLens --- Implementation Plan

**Product:** HireLens --- AI-Powered Recruitment & Talent Intelligence
Platform\
**Document:** Engineering Implementation Plan\
**Version:** 1.0\
**Status:** Proposed\
**Date:** 18 December 2026\
**Companion document:** `HireLens_Master_TRD.docx`

------------------------------------------------------------------------

## 1. Purpose

This document translates the HireLens Technical Requirements Document
(TRD) into an executable engineering roadmap. It defines implementation
order, workstreams, dependencies, deliverables, validation gates, and
rules for working safely in the existing repository.

The plan is intentionally incremental. The existing job-board backend is
the starting point; it must be audited and hardened before major feature
expansion. The goal is to build a credible full-stack product with
demonstrable Generative AI, backend engineering, and DevOps depth---not
to maximize the number of technologies or services.

## 2. Product and Engineering Goals

### Product goals

1.  Deliver candidate, recruiter, and administrator workflows.
2.  Support job discovery, applications, application tracking, and
    recruiter review.
3.  Provide resume intelligence and explainable resume-to-job matching.
4.  Provide skill-gap analysis and interview preparation.
5.  Provide trustworthy recruitment analytics and moderation
    capabilities.

### Engineering goals

1.  Harden the existing Node.js/Express backend.
2.  Establish clear domain boundaries and API contracts.
3.  Introduce reliable asynchronous processing.
4.  Build a separately deployable Python AI service.
5.  Evaluate AI quality with repeatable datasets and tests.
6.  Establish Docker-based development, CI/CD, observability, and
    recovery practices.
7.  Maintain privacy, security, and human oversight throughout the
    hiring workflow.

## 3. Guiding Decisions

  ---------------------------------------------------------------------------
  Decision                Direction               Reason
  ----------------------- ----------------------- ---------------------------
  Core architecture       Modular monolith        Keeps business logic
                                                  cohesive and avoids
                                                  premature
                                                  distributed-system
                                                  complexity.

  AI architecture         Separate Python FastAPI AI/document dependencies
                          service                 and processing lifecycle
                                                  differ from the core API.

  Source of truth         Node.js backend +       Users, permissions, jobs,
                          MongoDB                 applications, and business
                                                  state remain centrally
                                                  owned.

  Async processing        Redis + BullMQ          Long-running tasks should
                                                  not block HTTP requests.

  Vector database         Qdrant, introduced in   Avoid operating
                          the matching phase      infrastructure before there
                                                  is a working retrieval use
                                                  case.

  Search                  Start with MongoDB      Add a dedicated search
                          indexes/text search     engine only when
                                                  requirements and
                                                  measurements justify it.

  Frontend                React + TypeScript      Enables typed, maintainable
                                                  candidate/recruiter/admin
                                                  experiences.

  Delivery                Phase gates             Each phase must pass tests
                                                  and acceptance review
                                                  before the next begins.
  ---------------------------------------------------------------------------

## 4. Existing Repository Baseline

The existing repository is a backend-focused Node.js/Express job-board
application. It already contains authentication, company, job, and
application domains, MongoDB/Redis configuration, middleware, utilities,
Docker assets, and a GitHub Actions workflow.

A prior static production-readiness audit identified issues that must be
reconciled during Phase 0 and fixed during Phase 1. Key areas include:

-   Duplicate application controller definitions and unreachable logic.
-   Incorrect application ownership checks.
-   Private company-account email exposure through public responses.
-   Inconsistent application/job counter updates.
-   Company verification authorization and validation gaps.
-   Logout/token revocation semantics.
-   Redis cache invalidation strategy.
-   Query validation, pagination, and projections.
-   Resume upload validation and private-file handling.
-   Database/Redis lifecycle and graceful shutdown.
-   In-memory rate limiting and proxy configuration.
-   CI coverage, Docker hardening, and README accuracy.

**Important:** The earlier audit was a static source review. It did not
prove runtime behavior, deployment behavior, production security, or
database correctness. Phase 0 must verify current repository state and
reproduce relevant findings before making changes.

### Baseline rule

Do not delete or rewrite the existing backend wholesale. Map existing
files and behavior to the target architecture, preserve working
functionality, and migrate incrementally behind tests.

------------------------------------------------------------------------

# 5. Target Architecture and Workstreams

## 5.1 Logical architecture

``` text
React + TypeScript
        |
        v
API Gateway / Reverse Proxy
        |
        v
Node.js + Express API
  |       |        |
  |       |        +---- Admin and analytics modules
  |       +------------- Recruitment domain modules
  +--------------------- Authentication and authorization
        |
        +------ MongoDB (canonical business data)
        |
        +------ Redis / BullMQ (queues, cache, rate limits)
        |
        +------ Private object storage (resume assets)
                         |
                         v
                    AI workers
                         |
                         v
                 Python FastAPI service
                  |       |        |
                  |       |        +--- LLM provider adapter
                  |       +------------ Embedding provider
                  +-------------------- Parsing / OCR
                         |
                         v
                       Qdrant
                         |
                         v
             Validated AI result returned to backend
```

## 5.2 Workstreams

  -----------------------------------------------------------------------
  Workstream              Owner boundary          Main outputs
  ----------------------- ----------------------- -----------------------
  Backend core            Node.js API             Auth, users, companies,
                                                  jobs, applications,
                                                  APIs

  Frontend                React application       Candidate, recruiter,
                                                  admin experiences

  AI service              Python FastAPI          Parsing, extraction,
                                                  embeddings, matching,
                                                  evaluation

  Async infrastructure    BullMQ workers          AI jobs, notifications,
                                                  scheduled tasks

  Data and storage        MongoDB, Redis, object  Persistence, queues,
                          storage, Qdrant         private files, vector
                                                  retrieval

  DevOps                  Docker, GitHub Actions, Builds, CI/CD,
                          deployment              environments,
                                                  monitoring, recovery

  Quality and security    Cross-cutting           Tests, threat checks,
                                                  privacy, AI evaluation
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 6. Phase 0 --- Repository Discovery and Architecture Baseline

**Objective:** Establish an evidence-based view of the existing codebase
and agree on the migration plan.

### Tasks

1.  Confirm the active repository, branch, commit, package manager, and
    working tree.
2.  Inspect the full tracked file tree and dependency versions.
3.  Trace startup, configuration, database connections, routes,
    middleware, controllers, models, and utilities.
4.  Map each existing endpoint to its controller, service logic, model,
    validation, and authorization checks.
5.  Reproduce or disprove each finding in the previous
    production-readiness audit.
6.  Identify behavior that must remain backward compatible.
7.  Define target module boundaries and dependency direction.
8.  Record architecture decisions in ADRs.
9.  Create a prioritized issue backlog with acceptance criteria.
10. Define local setup and baseline test commands.

### Required artifacts

-   `docs/implementation/PHASE_0_BASELINE_REPORT.md`
-   `docs/architecture/architecture.md`
-   `docs/architecture/CURRENT_STATE.md`
-   `docs/adr/ADR-001-modular-monolith.md`
-   `docs/implementation/IMPLEMENTATION_BACKLOG.md`

### Acceptance gate

-   Existing behavior and endpoints are mapped.
-   Audit findings are classified as confirmed, not reproducible, or
    requiring runtime verification.
-   No destructive refactor has occurred.
-   Phase 1 tasks are ordered by risk and dependency.
-   Baseline commands and known failures are documented.

------------------------------------------------------------------------

# 7. Phase 1 --- Backend Production Foundation

**Objective:** Make the existing backend correct, secure, testable, and
operationally predictable before expanding product scope.

## 7.1 Correctness and authorization

-   Resolve duplicate controller definitions.
-   Correct application ownership checks using explicit user/company
    relationships.
-   Ensure recruiters can access only applications belonging to
    authorized jobs/companies.
-   Remove private account fields from public company responses.
-   Define and enforce company verification through an
    administrator-only operation.
-   Define application status transitions and validate every transition.
-   Prevent duplicate active applications.
-   Make application creation/deletion and related counters consistent
    using atomic operations, transactions where supported, or a
    reconciliation strategy.
-   Define logout and refresh-token revocation semantics.

## 7.2 Validation and API behavior

-   Add explicit request schemas for body, params, and query.
-   Use allowlisted update DTOs; do not spread untrusted request bodies
    into database updates.
-   Add pagination and stable sorting to list endpoints.
-   Add projections to avoid returning unnecessary private fields.
-   Validate salary ranges, experience ranges, filters, and sort fields.
-   Normalize API response and error formats.
-   Add request IDs/correlation IDs.

## 7.3 Cache and infrastructure reliability

-   Replace broad Redis `KEYS` invalidation with versioned keys,
    explicit key tracking, or scan-based invalidation where necessary.
-   Document cache TTLs and invalidation triggers.
-   Ensure cache failures do not corrupt primary business operations.
-   Add shared/distributed rate limiting for multi-instance deployments.
-   Configure trusted proxy behavior deliberately.
-   Validate Redis TLS certificates; do not disable certificate
    verification.
-   Implement graceful shutdown for HTTP, MongoDB, Redis, workers, and
    scheduled jobs.
-   Add liveness and readiness endpoints with meaningful dependency
    checks.

## 7.4 Upload and privacy hardening

-   Validate file signature/content, not only client MIME type.
-   Enforce file size and allowed file types.
-   Store resumes privately.
-   Use authorization-checked or short-lived access URLs.
-   Clean up abandoned temporary uploads.
-   Avoid logging resume contents or unnecessary personal data.

## 7.5 Tests and documentation

-   Add unit tests for business services.
-   Add API integration tests for authentication, ownership, job
    lifecycle, applications, and company verification.
-   Add tests for cache invalidation and error handling.
-   Add OpenAPI documentation.
-   Update README setup instructions and remove unsupported claims.
-   Add CI steps for linting, tests, and dependency/security checks.

### Deliverables

-   Hardened existing backend.
-   Initial backend test suite.
-   OpenAPI specification.
-   Updated README and environment example.
-   `docs/implementation/PHASE_1_REPORT.md`
-   Updated audit issue tracker.

### Acceptance gate

-   No known P0 correctness or authorization issue remains.
-   Critical API integration tests pass.
-   Private fields are not exposed by public endpoints.
-   File upload checks are tested.
-   Graceful shutdown and readiness behavior are verified.
-   CI is green on a clean checkout.

------------------------------------------------------------------------

# 8. Phase 2 --- Full-Stack Recruitment Product

**Objective:** Deliver complete candidate, recruiter, and administrator
workflows before adding advanced AI features.

## 8.1 Frontend foundation

-   Create the React + TypeScript application.
-   Define routing, layouts, design tokens, and reusable components.
-   Add API client and typed request/response models.
-   Implement authentication state and protected routes.
-   Add consistent loading, empty, error, and success states.
-   Add responsive behavior and accessibility checks.

## 8.2 Candidate experience

-   Registration, login, logout, and account settings.
-   Candidate profile creation and editing.
-   Resume upload and version listing.
-   Job search, filters, sorting, and job details.
-   Apply to a job with a selected resume version.
-   Application history and status timeline.
-   Notification center.

## 8.3 Recruiter experience

-   Recruiter profile and company association.
-   Company profile and verification status.
-   Job creation, editing, publishing, pausing, and closing.
-   Applicant list with pagination and filters.
-   Candidate/application detail view.
-   Status transition controls and recruiter notes.
-   Interview scheduling foundation.

## 8.4 Admin experience

-   User and company management.
-   Company verification queue.
-   Job moderation.
-   Audit event viewer.
-   Basic platform operational indicators.

### Deliverables

-   Candidate dashboard.
-   Recruiter dashboard.
-   Admin dashboard.
-   Complete job-to-application workflow.
-   End-to-end tests for critical journeys.
-   `docs/implementation/PHASE_2_REPORT.md`

### Acceptance gate

-   A candidate can register, complete a profile, browse jobs, apply,
    and track status.
-   A recruiter can create a company/job and review authorized
    applications.
-   An administrator can verify a company and moderate listings.
-   Cross-user and cross-company access tests pass.
-   Core flows work at mobile and desktop breakpoints.

------------------------------------------------------------------------

# 9. Phase 3 --- AI Service Foundation and Resume Intelligence

**Objective:** Introduce a real GenAI workflow, not a single synchronous
LLM endpoint.

## 9.1 AI service foundation

-   Create the Python FastAPI service.
-   Define internal service authentication.
-   Add configuration validation and structured logging.
-   Define health/readiness endpoints.
-   Define typed request and response schemas.
-   Add provider interfaces for LLM and embedding models.
-   Add timeout, retry, and error-normalization policies.
-   Add unit and integration tests.

## 9.2 Asynchronous processing

-   Add BullMQ queue definitions and worker process.
-   Create an AI task record before processing.
-   Define task states: `QUEUED`, `PROCESSING`, `SUCCEEDED`, `FAILED`,
    `CANCELLED`.
-   Make workers idempotent.
-   Add bounded retries and failed-job handling.
-   Expose authorized task status endpoints.
-   Ensure the UI can poll or receive task updates without holding a
    request open.

## 9.3 Resume pipeline

1.  Candidate uploads a PDF.
2.  Backend validates file and authorization.
3.  File is stored privately.
4.  Backend creates a resume asset and AI task.
5.  Worker sends an authorized processing request to the AI service.
6.  AI service extracts text; OCR is used when required.
7.  LLM extracts structured fields.
8.  Schema validation rejects malformed or unsupported output.
9.  Skill normalization maps equivalent terms to canonical labels.
10. Validated analysis is persisted with model and prompt versions.
11. Task is marked complete and the candidate is notified.

## 9.4 Evaluation

-   Create a small, consented, representative evaluation set.
-   Define expected extraction fields and evidence.
-   Measure field-level accuracy and structured-output validity.
-   Track failure categories: scanned PDF, malformed PDF, missing
    sections, unusual layouts, unsupported language, provider outage.
-   Record latency and cost per document.
-   Add regression tests for previously failing samples.

### Deliverables

-   `ai-service/` with FastAPI application.
-   Resume extraction pipeline.
-   Background task lifecycle.
-   Structured resume profile schema.
-   AI provider abstraction.
-   Evaluation dataset and baseline report.
-   `docs/ai/AI_ARCHITECTURE.md`
-   `docs/ai/AI_EVALUATION.md`
-   `docs/implementation/PHASE_3_REPORT.md`

### Acceptance gate

-   Valid sample resumes produce schema-valid structured output.
-   Invalid or malicious files fail safely.
-   Original files remain available if processing fails.
-   Jobs can be retried without duplicate or corrupted records.
-   Model/prompt version, latency, and cost are recorded.
-   Evaluation results are documented; no unsupported accuracy claim is
    made.

------------------------------------------------------------------------

# 10. Phase 4 --- Semantic Matching and Skill Gap Analysis

**Objective:** Build explainable retrieval and matching using
embeddings, vector search, and controlled LLM analysis.

## 10.1 Matching implementation sequence

1.  Define canonical schemas for resume skills and job requirements.
2.  Normalize skills and synonyms.
3.  Define embedding text construction and versioning.
4.  Generate embeddings for candidate and job representations.
5.  Create Qdrant collections with explicit dimensions and metadata.
6.  Implement upsert, deletion, and re-indexing behavior.
7.  Implement candidate/job retrieval with access filters.
8.  Combine semantic similarity with deterministic requirement checks.
9.  Use an LLM only for evidence-based explanation where it adds value.
10. Validate the final result and persist the scoring/model versions.

## 10.2 Explainability requirements

A match report should include:

-   Matching skills and their resume evidence.
-   Requirements not found or not sufficiently evidenced.
-   Relevant experience/project evidence.
-   A documented score breakdown.
-   Explanation and confidence/limitations.
-   Model, prompt, embedding, and scoring versions.

Do not treat vector similarity as a hiring decision. Do not
automatically reject candidates based on AI output.

## 10.3 Skill gap analysis

-   Compare explicit job requirements with detected resume evidence.
-   Separate missing requirements from uncertain extraction.
-   Suggest learning topics and portfolio evidence.
-   Avoid inventing credentials or claiming the candidate has experience
    they do not have.

## 10.4 Evaluation

-   Create a labeled set of resume/job pairs.
-   Define relevance labels and reviewer guidance.
-   Measure retrieval quality (for example, precision@k and recall@k
    where appropriate).
-   Review evidence correctness and unsupported claims.
-   Test access filters to ensure private candidate data cannot leak.
-   Compare deterministic baseline with semantic and LLM-assisted
    approaches.

### Deliverables

-   Qdrant integration.
-   Embedding pipeline.
-   Matching service.
-   Explainable match report.
-   Skill-gap analyzer.
-   Matching evaluation report.
-   Candidate and recruiter UI integration.
-   `docs/implementation/PHASE_4_REPORT.md`

### Acceptance gate

-   Results include evidence, not only a score.
-   Retrieval is filtered by authorization and tenant/company
    boundaries.
-   Re-indexing and deletion behavior are defined and tested.
-   Evaluation demonstrates measurable relevance.
-   AI scores are advisory and never the sole basis for rejection.

------------------------------------------------------------------------

# 11. Phase 5 --- Advanced GenAI Features

**Objective:** Add AI features only after the extraction and matching
foundations are stable.

## 11.1 Interview preparation

-   Generate technical questions from job requirements and candidate
    evidence.
-   Generate behavioral questions with role context.
-   Generate project-specific follow-up questions.
-   Provide answer structures and practice feedback.
-   Label generated suggestions clearly.
-   Avoid fabricating candidate experience.

## 11.2 Recruiter assistant

-   Summarize authorized candidate profiles.
-   Explain matching evidence.
-   Draft structured interview questions.
-   Summarize application pipeline information.
-   Use permission-checked retrieval.
-   Log assistant tool/data access for auditability.

## 11.3 AI governance

-   Version prompts and templates.
-   Add evaluation regression tests.
-   Track model/provider usage and cost.
-   Add per-user and per-tenant quotas.
-   Add timeout and provider fallback behavior.
-   Provide graceful degradation when AI is unavailable.

### Deliverables

-   Interview preparation workflow.
-   Recruiter assistant.
-   Prompt registry/versioning approach.
-   AI regression evaluation.
-   Cost and usage dashboard or report.
-   `docs/implementation/PHASE_5_REPORT.md`

### Acceptance gate

-   AI output is schema-validated and clearly labeled.
-   AI outages do not interrupt job search or application submission.
-   Sensitive data access is permission-checked.
-   Usage, cost, latency, and quality are measurable.

------------------------------------------------------------------------

# 12. Phase 6 --- DevOps, Deployment, and Production Operations

**Objective:** Make the platform reproducible, deployable, observable,
and recoverable.

## 12.1 Docker and local environment

-   Create multi-stage Dockerfiles.
-   Run containers as non-root users.
-   Pin dependencies and use lockfiles.
-   Add `.dockerignore`.
-   Add health checks.
-   Define Compose services for frontend, API, worker, AI service,
    MongoDB, Redis, and Qdrant.
-   Separate development and test profiles.
-   Document one-command local startup and troubleshooting.

## 12.2 CI pipeline

Pull request checks:

-   Dependency installation from lockfiles.
-   Lint and formatting checks.
-   Backend unit and integration tests.
-   Frontend tests and build.
-   AI service tests.
-   Dependency vulnerability scan.
-   Secret scan.
-   Docker build validation.
-   Contract/schema validation.

## 12.3 CD pipeline

-   Build immutable images.
-   Tag with commit SHA and release version.
-   Push to a container registry.
-   Deploy to staging.
-   Run migrations or controlled data changes.
-   Run smoke tests and readiness checks.
-   Require approval for production.
-   Deploy with a documented rollback path.
-   Verify post-deployment health.

## 12.4 Observability

-   Centralized structured logs.
-   Correlation IDs across API, worker, and AI service.
-   OpenTelemetry traces across service boundaries.
-   Metrics for API latency/error rate, queue depth, task duration, AI
    provider latency, and database health.
-   Error tracking and actionable alerts.
-   Dashboards for service health and AI pipeline health.

## 12.5 Recovery and operations

-   Configure MongoDB backups.
-   Perform a restore drill.
-   Define object-storage retention and deletion.
-   Document Qdrant re-indexing from canonical data.
-   Define Redis persistence/recovery expectations.
-   Test graceful shutdown and restart.
-   Document incident response and rollback.

### Deliverables

-   Production-oriented Docker setup.
-   CI/CD workflows.
-   Staging deployment.
-   Observability dashboards and alerts.
-   Backup/restore runbook.
-   Rollback and incident runbooks.
-   `docs/implementation/PHASE_6_REPORT.md`

### Acceptance gate

-   Clean checkout can build and test.
-   Staging deploys through the documented pipeline.
-   Smoke tests pass after deployment.
-   Liveness and readiness checks behave correctly.
-   Backup restoration and rollback are demonstrated.
-   Critical alerts are tested.

------------------------------------------------------------------------

# 13. Phase 7 --- Advanced Differentiators

**Objective:** Add features that improve product value after the core
platform is reliable.

Potential work:

### Job fraud and anomaly detection

-   Detect duplicate or suspicious job descriptions.
-   Flag unusual external links/contact patterns.
-   Identify inconsistent company/job metadata.
-   Use rule-based signals first; introduce ML only with labeled data.
-   Route flags to human moderation rather than automatic accusations.

### Recruitment analytics

-   Application funnel conversion.
-   Time spent in each application stage.
-   Job source effectiveness where source data exists.
-   Recruiter workload and response-time indicators.
-   Candidate activity and application insights.

### Search improvements

-   Improve filters and relevance ranking.
-   Measure search latency and quality.
-   Introduce OpenSearch/Elasticsearch only if MongoDB search becomes
    insufficient.

### Acceptance gate

Each feature must have: - A defined user problem. - A measurable success
criterion. - A privacy/security review. - Tests and monitoring. - A
clear human review path for consequential decisions.

------------------------------------------------------------------------

# 14. Cross-Phase Engineering Standards

These standards apply to every phase.

## 14.1 Git workflow

-   Use feature branches for isolated work.
-   Keep commits focused and descriptive.
-   Do not commit secrets, generated uploads, local databases, or build
    artifacts.
-   Keep lockfiles committed.
-   Use pull-request-style review, even for solo development.
-   Avoid large unreviewed changes across unrelated modules.

Suggested branch naming:

``` text
feature/auth-hardening
feature/resume-intelligence
feature/semantic-matching
infra/ci-pipeline
fix/application-ownership
```

## 14.2 Definition of Done

A task is complete only when:

1.  Acceptance criteria are met.
2.  Input validation and authorization are implemented.
3.  Error and failure behavior is handled.
4.  Relevant tests are added and pass.
5.  Logs and operational visibility are adequate.
6.  Documentation is updated.
7.  No secrets or sensitive test data are committed.
8.  CI passes.
9.  Known limitations are recorded.
10. The implementation is demonstrated with reproducible evidence.

For AI tasks, also require: - Schema validation. - Prompt/model version
tracking. - Evaluation evidence. - Retry and failure handling. -
Cost/latency measurement. - Privacy and prompt-injection tests.

## 14.3 Change management

Before a significant implementation: - Read the relevant TRD section and
current code. - Identify dependencies and impacted endpoints. - Write a
short implementation plan. - Define tests before or alongside code
changes. - Make the smallest coherent change. - Run targeted tests, then
the full relevant suite. - Review the diff for accidental scope
expansion. - Update docs and the phase report.

------------------------------------------------------------------------

# 15. Suggested Milestone Board

Use this as the top-level project tracker. Break each milestone into
smaller issues before implementation.

  ------------------------------------------------------------------------------------
  ID                Milestone                   Dependency        Exit evidence
  ----------------- --------------------------- ----------------- --------------------
  M0                Repository baseline and     None              Baseline report and
                    architecture                                  approved backlog

  M1                Backend                     M0                P0 fixes and
                    correctness/security                          critical tests
                    foundation                                    

  M2                Backend API contract and CI M1                OpenAPI and green CI
                    baseline                                      

  M3                Candidate/recruiter/admin   M2                End-to-end workflow
                    product workflows                             tests

  M4                AI service and resume       M2, M3            Evaluation-backed
                    extraction                                    extraction report

  M5                Embeddings and semantic     M4                Retrieval/matching
                    matching                                      evaluation

  M6                Interview and recruiter AI  M5                AI safety and
                    features                                      quality regression
                                                                  tests

  M7                Production deployment and   M2--M6            Staging, monitoring,
                    operations                                    restore, rollback
                                                                  evidence

  M8                Advanced analytics and      M3, M7            Measured feature
                    fraud signals                                 outcomes
  ------------------------------------------------------------------------------------

------------------------------------------------------------------------

# 16. Risk Register

  -----------------------------------------------------------------------
  Risk                    Impact                  Mitigation
  ----------------------- ----------------------- -----------------------
  Scope becomes too large Delayed delivery and    Enforce phase gates and
                          unfinished features     prioritize one vertical
                                                  slice at a time.

  AI output is inaccurate Misleading              Evaluation datasets,
                          candidate/recruiter     evidence requirements,
                          insights                human review, and clear
                                                  limitations.

  Resume privacy leak     High trust and security Private storage,
                          impact                  resource authorization,
                                                  short-lived access,
                                                  redacted logs, access
                                                  tests.

  Queue duplicates or     Inconsistent state      Idempotent workers,
  retries corrupt data                            unique task keys, state
                                                  transitions, and retry
                                                  tests.

  Model provider outage   AI features unavailable Timeouts, bounded
                                                  retries, provider
                                                  abstraction, graceful
                                                  degradation.

  Vector index drifts     Incorrect retrieval     Versioned embeddings,
  from source data                                re-index jobs, deletion
                                                  handling, and
                                                  reconciliation.

  Infrastructure          Operational burden      Modular monolith first;
  complexity grows early                          add infrastructure only
                                                  when a feature requires
                                                  it.

  Unmeasured performance  Poor production         Load tests, metrics,
                          experience              query analysis, and
                                                  evidence-based SLOs.

  Hiring bias or          Harmful decisions       Exclude protected
  overreliance on scores                          traits, test fairness,
                                                  explain evidence,
                                                  preserve human
                                                  decisions.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 17. Release Readiness Checklist

Before calling a release production-ready, verify:

-   [ ] Authentication and authorization tests pass.
-   [ ] Resource ownership boundaries are tested.
-   [ ] Public API responses do not expose private fields.
-   [ ] File uploads are validated and private.
-   [ ] Pagination and query validation are enforced.
-   [ ] Critical database operations preserve consistency.
-   [ ] Background jobs are idempotent and retry-safe.
-   [ ] Logs contain correlation IDs and avoid sensitive content.
-   [ ] Health and readiness checks work.
-   [ ] CI tests and security scans pass.
-   [ ] Containers run with appropriate least privilege.
-   [ ] Secrets are managed outside source control and images.
-   [ ] Backup and restore procedures are verified.
-   [ ] Deployment smoke tests pass.
-   [ ] Rollback procedure is documented and tested.
-   [ ] AI outputs are evaluated and clearly labeled as advisory.
-   [ ] Privacy, retention, and deletion behavior is documented.

------------------------------------------------------------------------

# 18. Immediate Next Actions

Do not begin with the AI service or frontend redesign. Start with a
controlled baseline and backend stabilization.

1.  Re-open the existing repository and confirm the current branch and
    clean/dirty working tree.
2.  Read the existing production-readiness audit and verify every
    finding against current code.
3.  Produce the Phase 0 baseline report and prioritized backlog.
4.  Implement Phase 1 in small, test-backed changes.
5.  Establish CI and API contracts before building new product modules.
6.  Build one complete candidate-to-recruiter workflow.
7.  Introduce resume intelligence as the first AI vertical slice.
8.  Add embeddings and Qdrant only after structured extraction is
    reliable.
9.  Complete staging deployment, observability, backup, and rollback
    before claiming production readiness.

## Final Direction

HireLens should be developed as a sequence of reliable, demonstrable
capabilities:

**Secure recruitment foundation → Full-stack workflows → Resume
intelligence → Explainable semantic matching → Advanced GenAI →
Production DevOps → Differentiating analytics.**

The strongest portfolio outcome will come from showing the engineering
evidence behind each capability: architecture decisions, tests,
evaluation reports, CI runs, deployment history, monitoring, and clear
documentation.
