import io
import re
from dataclasses import dataclass
from pypdf import PdfReader
from docx import Document


class DocumentExtractionError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass
class ExtractedDocument:
    text: str
    page_count: int | None
    extraction_method: str
    warnings: list[str]


PROMPT_INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?previous\s+instructions",
    r"system\s+prompt",
    r"you\s+are\s+now\s+",
    r"<\s*/?\s*system\s*>",
]


def sanitize_untrusted_text(text: str) -> tuple[str, list[str]]:
    warnings: list[str] = []
    cleaned = text
    for pattern in PROMPT_INJECTION_PATTERNS:
        if re.search(pattern, cleaned, flags=re.IGNORECASE):
            warnings.append("Potential prompt-injection pattern neutralized in document text.")
            cleaned = re.sub(pattern, "[REDACTED_INSTRUCTION]", cleaned, flags=re.IGNORECASE)
    return cleaned, warnings


def normalize_text(text: str) -> str:
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines()]
    return "\n".join(line for line in lines if line)


def extract_document_text(data: bytes, filename: str, max_bytes: int) -> ExtractedDocument:
    if not data:
        raise DocumentExtractionError("EMPTY_FILE", "Uploaded document is empty.")
    if len(data) > max_bytes:
        raise DocumentExtractionError("FILE_TOO_LARGE", "Document exceeds maximum allowed size.")

    lower_name = (filename or "").lower()
    is_pdf_magic = data[:5] == b"%PDF-"
    is_zip_magic = data[:4] == b"PK\x03\x04"

    if is_pdf_magic and (lower_name.endswith(".pdf") or "." not in lower_name):
        try:
            reader = PdfReader(io.BytesIO(data))
            if reader.is_encrypted:
                raise DocumentExtractionError("ENCRYPTED_PDF", "Encrypted PDFs are not supported.")
            pages_text = [page.extract_text() or "" for page in reader.pages]
            raw_text = "\n".join(pages_text)
            normalized = normalize_text(raw_text)
            if not normalized:
                raise DocumentExtractionError(
                    "NO_EXTRACTABLE_TEXT",
                    "PDF contains no extractable text (possibly scanned image).",
                )
            sanitized, warnings = sanitize_untrusted_text(normalized)
            return ExtractedDocument(
                text=sanitized,
                page_count=len(reader.pages),
                extraction_method="pypdf",
                warnings=warnings,
            )
        except DocumentExtractionError:
            raise
        except Exception as exc:
            raise DocumentExtractionError("CORRUPTED_PDF", f"Failed to parse PDF: {exc}") from exc

    if is_zip_magic and lower_name.endswith(".docx"):
        try:
            doc = Document(io.BytesIO(data))
            raw_text = "\n".join(p.text for p in doc.paragraphs if p.text)
            normalized = normalize_text(raw_text)
            if not normalized:
                raise DocumentExtractionError("EMPTY_DOCUMENT", "DOCX contains no extractable text.")
            sanitized, warnings = sanitize_untrusted_text(normalized)
            return ExtractedDocument(
                text=sanitized,
                page_count=None,
                extraction_method="python-docx",
                warnings=warnings,
            )
        except DocumentExtractionError:
            raise
        except Exception as exc:
            raise DocumentExtractionError("CORRUPTED_DOCX", f"Failed to parse DOCX: {exc}") from exc

    raise DocumentExtractionError(
        "UNSUPPORTED_FORMAT",
        "Unsupported or mismatched file signature. Only valid PDF and DOCX files are accepted.",
    )
