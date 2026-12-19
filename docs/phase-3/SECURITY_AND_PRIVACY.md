# Phase 3 Security & Privacy Report

- **Internal Service Auth:** `ai-service` requires `X-Internal-Secret` (`hmac.compare_digest`); unauthorized requests receive `401`.
- **Untrusted Input & Prompt Injection:** `document_extractor.py` sanitizes prompt-injection patterns (`[REDACTED_INSTRUCTION]`) and validates PDF/DOCX magic bytes (`%PDF-`, `PK\x03\x04`).
- **Data Minimization:** Raw resume text is not logged; no protected characteristics are inferred.
- **Authorization:** Candidates can only process/view their own resumes; recruiters can only view matches for applications belonging to their company's jobs.
