"""Turns a job description pasted from any site into the title, requirement lines and description the parser reads."""
import re

from app.schemas.job import JobParseRequest, ParsedJob
from app.services.extraction.document_extractor import sanitize_untrusted_text
from app.services.parsing.job_parser import NEUTRAL_HEADER, PREFERRED_CUE, PREFERRED_HEADER, REQUIRED_HEADER, parse_job_description
from app.services.parsing.resume_parser import BULLET, ROLE_WORDS

REQUIRED = re.compile(
    r"(?:(?:key|required|technical|core|must[- ]have|mandatory|primary|essential|basic) )*(?:skills?|qualifications?|requirements?|"
    r"competenc(?:y|ies)|tech(?:nology)? stack)(?: (?:required|needed|and (?:experience|qualifications|requirements)|& experience))?|"
    r"who you are|your (?:profile|skills|background)|what you(?:'ll)? (?:bring|need)|what we(?:'re| are)? look(?:ing)? for|"
    r"you (?:have|bring|should have)|(?:desired )?candidate profile|experience(?: required| (?:and|&) skills)?|education|must[- ]haves?",
    re.IGNORECASE,
)
PREFERRED = re.compile(
    r"(?:nice|good)[- ]to[- ]haves?|preferred(?: (?:skills?|qualifications?|experience))?|bonus(?: points| skills)?|"
    r"desirable(?: skills)?|desired skills|(?:it(?:'s| is) )?a plus|pluses|secondary skills",
    re.IGNORECASE,
)
NEUTRAL = re.compile(
    r"(?:(?:key|your|main|core) )?(?:job )?(?:responsibilities|duties)|(?:job )?(?:description|summary|overview)|(?:about|why) .{1,40}|"
    r"what (?:you(?:'ll| will)|we) (?:do|offer).{0,20}|benefits|perks.{0,20}|the role|role(?: overview)?|day to day|how to apply|"
    r"location|salary|compensation|equal opportunit.{0,30}",
    re.IGNORECASE,
)
# "You know SEO": without the words around it, the parser can tell that a name is a skill.
ADDRESSED = re.compile(r"^(?:you(?:'ve| have| should| must| can)?\s+)(?:know|have|used?|worked with|understand)\s+", re.IGNORECASE)
INLINE = re.compile(r"^([A-Za-z][A-Za-z' &-]{2,40})\s*:\s+(\S.*)$")


def _heading(line: str) -> str | None:
    text = line.strip(" -–—•*#:_").replace("’", "'")
    if not text or len(text) > 60:
        return None
    if PREFERRED.fullmatch(text) or PREFERRED_HEADER.match(text):
        return "preferred"
    if REQUIRED.fullmatch(text) or REQUIRED_HEADER.match(text):
        return "required"
    if NEUTRAL.fullmatch(text) or NEUTRAL_HEADER.match(text):
        return "neutral"
    return None


def read_job_text(title: str, text: str) -> tuple[ParsedJob, str, list[str]]:
    """The parsed job, its cleaned text and any warnings."""
    clean, warnings = sanitize_untrusted_text(text.replace("’", "'"))
    lines = [line.strip() for line in clean.splitlines() if line.strip()]
    title = title.strip()
    if not title and lines and len(lines[0]) <= 90 and not _heading(lines[0]) and ROLE_WORDS.search(lines[0]):
        title = re.sub(r"^(?:job )?(?:title|role|position)\s*[:\-]\s*", "", lines.pop(0), flags=re.IGNORECASE)

    required: list[str] = []
    preferred: list[str] = []
    description: list[str] = []
    into = description
    for line in lines:
        kind = _heading(line)
        inline = INLINE.match(BULLET.sub("", line)) if kind is None else None
        inline_kind = _heading(inline.group(1)) if inline else None
        if kind:
            into = {"required": required, "preferred": preferred, "neutral": description}[kind]
        elif inline_kind in ("required", "preferred"):
            (required if inline_kind == "required" else preferred).append(inline.group(2))
        elif inline_kind == "neutral":
            into = description
            into.append(inline.group(2))
        else:
            into.append(BULLET.sub("", line))
    requirements = required[:60] + (["Preferred"] + preferred[:39] if preferred else [])
    job = parse_job_description(
        JobParseRequest(
            title=title or "This job", description="\n".join(description),
            requirements=[ADDRESSED.sub("", line)[:2000] for line in requirements],
        )
    )
    if job.warnings and any(not PREFERRED_CUE.search(r.evidence or "") for r in job.requirements):
        # Plain prose: everything it names was taken as required, also what it calls a plus.
        job.requirements = [
            r.model_copy(update={"kind": "preferred"}) if PREFERRED_CUE.search(r.evidence or "") else r for r in job.requirements
        ]
    return job, clean, warnings
