# Target Architecture — HireLens

```mermaid
flowchart TB
    FE["React + TypeScript Frontend"] --> GW["API Gateway / Reverse Proxy"]
    GW --> API["Node.js + Express Core API (Modular Monolith)"]
    API --> MONGO[("MongoDB (Canonical State)")]
    API --> REDIS[("Redis + BullMQ (Cache, Queues, Rate Limits)")]
    API --> OBJ["Private Object Storage (Resumes)"]
    REDIS --> WORKER["Background Workers"]
    WORKER --> AI["Python + FastAPI AI Service"]
    AI --> QDRANT[("Qdrant Vector DB (Phase 4+)")]
```
