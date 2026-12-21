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


def _page_text(page) -> str:
    """The text of a page, with lines that an editor appended at the end put back where they are seen.

    PDF editors store a changed text box after everything else, which would file its lines under the last heading.
    Columns also start again at the top, so lines only move into free space at the left margin they share.
    """
    fragments: list[tuple[float, float, str]] = []

    def visit(text, cm, tm, _font, _size) -> None:
        if text.strip():
            fragments.append((tm[4] * cm[0] + tm[5] * cm[2] + cm[4], tm[4] * cm[1] + tm[5] * cm[3] + cm[5], text))

    stored = page.extract_text(visitor_text=visit) or ""
    lines: list[list] = []  # [x, y, text]
    for x, y, text in fragments:
        if lines and abs(lines[-1][1] - y) < 2:
            lines[-1][0] = min(lines[-1][0], x)
            lines[-1][2] += text
        else:
            lines.append([x, y, text])

    def squeeze(text: str) -> str:
        return re.sub(r"\s+", "", text)

    texts = [line for line in stored.splitlines() if line.strip()]
    # Moving is only safe when pypdf broke the lines in the same places.
    if [squeeze(t) for t in texts] != [squeeze(line[2]) for line in lines]:
        return stored
    split = next((i for i in range(1, len(lines)) if lines[i][1] > lines[i - 1][1] + 2), None)
    if split is None:
        return stored

    placed = list(range(split))
    left, top, bottom = min(line[0] for line in lines[:split]), lines[0][1], lines[split - 1][1]
    indent = max(line[0] for line in lines[:split])
    for i in range(split, len(lines)):
        x, y, _ = lines[i]
        free = all(abs(lines[j][1] - y) > 6 for j in placed)
        if not (free and bottom - 2 <= y <= top and left - 2 <= x <= indent + 2):
            return stored
        placed.append(i)
    # A second column beside the first has many lines starting at a margin of its own.
    margins = {round(lines[i][0] / 5) for i in range(split)}
    if sum(round(lines[i][0] / 5) not in margins for i in range(split, len(lines))) > 0.3 * (len(lines) - split):
        return stored
    return "\n".join(texts[i] for i in sorted(placed, key=lambda i: -lines[i][1]))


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
            pages_text = [_page_text(page) for page in reader.pages]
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
