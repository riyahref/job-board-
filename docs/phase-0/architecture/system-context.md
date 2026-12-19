# System Context — HireLens

```mermaid
flowchart LR
    Candidate["Candidate"] --> HireLens["HireLens Platform"]
    Recruiter["Recruiter / Company"] --> HireLens
    Admin["Platform Admin"] --> HireLens
    HireLens --> Email["SMTP / Email Provider"]
    HireLens --> Storage["Private Object Storage"]
    HireLens --> LLM["AI / LLM Provider (Phase 3+)"]
```
