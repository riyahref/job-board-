# AI Service Design — Phase 3

- **Framework:** FastAPI (`ai-service/app/main.py`) with Pydantic v2 validation and structured JSON logging.
- **Security:** `X-Internal-Secret` constant-time HMAC verification on all `/api/v1/*` routes; `X-Correlation-Id` middleware; no public access; Docker container runs as non-root `appuser` without exposed host ports.
- **LLM Abstraction:** `LLMProvider` base class (`app/providers/llm/base.py`); development/test runs use `non_llm_deterministic` mode when no external LLM key is configured.
