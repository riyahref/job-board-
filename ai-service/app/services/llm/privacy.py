"""What may be sent to an external language model.

Job postings are written by recruiters to be published, so they may go out once contact details are removed.
Anything about a candidate stays inside unless all three conditions hold: the operator allowed it, the operator
confirmed that the provider keeps no data (Groq: Zero Data Retention in Data Controls), and the candidate consented.
Removing names and contact details does not make a resume anonymous, so it is never a reason to send one. Only the ATS
advice sends lines of a resume, after the person agreed to exactly that; everything else sends skill names.
"""
import re

from app.config.settings import Settings, settings as default_settings
from app.services.skills.extractor import redact_contact_details

# Text that could close the delimiters around a document, written in any case or spacing.
_DELIMITER = re.compile(r"<\s*/?\s*(?:job_posting|candidate_summary|resume_lines|findings|system|instructions?)\b[^>]*>", re.IGNORECASE)


def candidate_data_permitted(consent: bool, config: Settings = default_settings) -> tuple[bool, str | None]:
    if not config.llm_allow_candidate_data:
        return False, "candidate_data_not_enabled"
    if not config.llm_zero_data_retention_confirmed:
        return False, "zero_data_retention_not_confirmed"
    if not consent:
        return False, "no_consent"
    return True, None


def prepare_document(text: str, limit: int) -> str:
    """Contact details removed, delimiters neutralized, length bounded."""
    return _DELIMITER.sub(" ", redact_contact_details(text))[:limit]
