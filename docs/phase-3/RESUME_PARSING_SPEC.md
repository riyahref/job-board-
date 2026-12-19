# Resume Parsing & Job Parsing Specification — Phase 3

- **Extraction (`document_extractor.py`):** Validates PDF (`%PDF-`) and DOCX (`PK\x03\x04`) magic bytes, enforces 5MB limit, rejects encrypted/empty/corrupted files, and sanitizes prompt-injection patterns (`[REDACTED_INSTRUCTION]`).
- **Resume Parsing (`resume_parser.py`):** Extracts only source-supported fields (`personal`, `skills`, `experience`, `education`, `projects`) without fabricating missing fields or inferring protected characteristics.
- **Job Parsing (`job_parser.py`):** Extracts `required_skills`, `preferred_skills`, `experience_requirements`, and `technologies` while preserving recruiter-entered fields.
