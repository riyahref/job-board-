# AI Service Dependency Security Report — Phase 3.3

**Date:** 2026-12-19

- Switched `ai-service/Dockerfile` to `python:3.12-alpine`, upgraded `pip` at build time, purged `gcc` and `musl-dev` build tools after installation.
- Post-remediation Docker Scout scan dropped from `2C, 3H, 12M, 28L, 1?` to **`0C, 1H, 1M, 1L`**.
- All 5/5 `pytest` checks (`test_ai_service.py`) pass.
