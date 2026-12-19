# Resource Usage Report — Phase 3.1

**Date:** 2026-12-19  
**Command:** `docker stats --no-stream hirelens-mongo hirelens-redis hirelens-ai-service hirelens-api hirelens-frontend`

| Container | CPU % | Mem Usage | Mem % | PIDs |
|---|---:|---:|---:|---:|
| `hirelens-mongo` | 63.16% | 83.95 MiB | 1.08% | 44 |
| `hirelens-redis` | 1.02% | 9.223 MiB | 0.12% | 6 |
| `hirelens-ai-service` | 0.30% | 47.20 MiB | 0.61% | 1 |
| `hirelens-api` | 0.45% | 79.81 MiB | 1.02% | 11 |
| `hirelens-frontend` | 0.00% | 12.20 MiB | 0.16% | 13 |
