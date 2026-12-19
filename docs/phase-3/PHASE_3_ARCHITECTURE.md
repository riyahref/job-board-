# Phase 3 Architecture — HireLens

```mermaid
flowchart TB
    FE["React + TypeScript Frontend"] --> API["Node.js + Express Core API"]
    API --> MONGO[("MongoDB (Canonical + AI Results)")]
    API --> REDIS[("Redis + BullMQ Queue")]
    REDIS --> WORKER["Node.js AI Queue Worker"]
    WORKER -->|"X-Internal-Secret + X-Correlation-Id"| AI["Python FastAPI AI Service (ai-service/)"]
    AI --> EXT["PDF/DOCX Extractor + Normalizer"]
    AI --> PARSE["Resume & Job Parsers (Deterministic + LLMProvider)"]
    AI --> MATCH["Explainable Matching Engine"]
```

- **Ownership:** Node.js owns auth, RBAC, resume ownership, BullMQ orchestration, and MongoDB persistence. Python FastAPI owns document extraction, structured parsing, and explainable compatibility scoring. Frontend never calls Python directly.
- **Qdrant Decision:** Deferred (not introduced in Phase 3) because deterministic skill/experience/project coverage scoring satisfies Phase 3 requirements without vector DB operational overhead.
