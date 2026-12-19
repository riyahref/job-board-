# Security Regression Report — Phase 3.3

**Date:** 2026-12-19

- **Authentication & Authorization:** `api.test.js`, `phase2.test.js`, `phase3.test.js`, and `isolation-and-ai.spec.ts` all pass (`401` revoked JWT, `503` Redis fail-closed, `403` RBAC/IDOR).
- **AI Security:** `test_ai_service.py` passes (`401` missing internal secret, `422` corrupted PDF, prompt-injection sanitization).
- **Container Security:** UID `1000` (non-root) and `no-new-privileges:true` verified on running containers; internal services have no host ports.
