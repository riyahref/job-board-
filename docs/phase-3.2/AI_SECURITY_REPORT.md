# AI Security Report — Phase 3.2

**Date:** 2026-12-19  
**Status:** **VERIFIED**

- Python pytest (`test_ai_service.py`) verified:
  - Missing `X-Internal-Secret` returns `401`.
  - Corrupted PDF returns `422`.
  - Prompt-injection patterns in DOCX resumes are neutralized (`[REDACTED_INSTRUCTION]`) with warning emitted.
- Node.js `phase3.test.js` verified:
  - Cross-candidate and cross-company match access returns `403`.
  - Duplicate resume processing requests are idempotent.
