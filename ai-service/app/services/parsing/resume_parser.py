"""Deterministic resume parser.

Rule: a skill is attributed to a job or project only when that entry's own text mentions it.
"""
import re
from dataclasses import dataclass, field

from app.schemas.resume import (
    EducationItem,
    ExperienceItem,
    ParsedResume,
    PersonalInfo,
    ProjectItem,
    SkillEvidence,
    SkillProfileItem,
    SkillsInfo,
    SourceMetadata,
)
from app.services.extraction.document_extractor import ExtractedDocument
from app.services.skills.extractor import (
    custom_skill_id,
    find_skill_mentions,
    normalize_skill,
    redact_contact_details,
)
from app.services.skills.taxonomy import get_taxonomy
from app.versions import PARSER_VERSION, PROCESSING_MODE

MAX_LINES = 1500
MAX_EVIDENCE_PER_SKILL = 5
MAX_EVIDENCE_CHARS = 240
MAX_ENTRIES = 20

SECTION_HEADERS = {
    "summary": r"(?:professional |career |executive )?summary|profile|about(?: me)?|(?:career )?objective",
    "skills": r"(?:technical |core |key |professional |soft )?(?:skills|competencies|technologies|tech stack)"
    r"(?: (?:&|and) (?:tools|technologies|skills|interests))?|tools(?: (?:&|and) technologies)?",
    "experience": r"(?:work |professional |relevant |industry )?experience|employment(?: history)?|"
    r"work history|internships?|career history",
    "project": r"(?:personal |academic |key |selected |side |major |notable )?projects?|portfolio|open[- ]source(?: contributions)?",
    "education": r"education(?:al)?(?: (?:background|qualifications?|details))?|academics?|academic background|qualifications",
    "certification": r"certifications?(?: (?:&|and) (?:courses|training|licenses|achievements?))?|courses|licenses|training",
    "achievement": r"achievements?(?: (?:&|and) (?:certifications?|awards?))?|awards?(?: (?:&|and) (?:honou?rs|achievements))?|honou?rs|accomplishments|publications",
    "other": r"languages known|spoken languages|interests|hobbies|references|volunteer(?:ing)?(?: experience)?|"
    r"extracurricular(?: activities)?|personal details|declaration|"
    r"leadership(?: (?:(?:&|and) (?:community|activities|volunteering|involvement)|experience|roles))?|positions? of responsibility",
}
HEADER_PATTERNS = {name: re.compile(rf"^(?:{body})\s*:?$", re.IGNORECASE) for name, body in SECTION_HEADERS.items()}
INLINE_HEADER = re.compile(
    r"^(technical skills|skills|tech stack|technologies|tools|languages|frameworks|databases|soft skills|"
    r"projects?|summary|certifications?)\s*[:\-–]\s*(\S.*)$",
    re.IGNORECASE,
)
INLINE_TO_SECTION = {"project": "project", "projects": "project", "summary": "summary"}

ROLE_WORDS = re.compile(
    r"\b(?:engineer|developer|intern|architect|manager|analyst|consultant|administrator|designer|scientist|"
    r"programmer|tester|lead|specialist|associate|trainee|officer|director|assistant)\b",
    re.IGNORECASE,
)
DEGREE_WORDS = re.compile(
    r"\b(?:b\.?\s?tech|b\.?\s?e|b\.?\s?sc|m\.?\s?sc|m\.?\s?tech|bca|mca|mba|ph\.?d|bachelor|master|diploma|"
    r"university|institute|college|school)\b",
    re.IGNORECASE,
)

MONTHS = {m: i + 1 for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split())}
_MONTH = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}\.?"
_POINT = rf"(?:{_MONTH}\s*,?\s*'?\d{{4}}|\d{{1,2}}/\d{{4}}|\d{{4}})"
DATE_RANGE = re.compile(
    rf"\b({_POINT})\s*(?:-|–|—|to|until)\s*({_POINT}|present|current|now|today|ongoing|till date)\b", re.IGNORECASE
)
SINCE = re.compile(rf"\bsince\s+({_POINT})\b", re.IGNORECASE)
BULLET = re.compile(r"^\s*(?:[•●▪◦‣*–]|-\s)\s*")

# How strongly each kind of evidence supports a skill. Design weights, not measured probabilities.
SECTION_CONFIDENCE = {
    "experience": 0.90,
    "project": 0.85,
    "skills": 0.70,
    "certification": 0.65,
    "summary": 0.60,
    "education": 0.55,
    "other": 0.50,
}


@dataclass
class _Line:
    section: str
    text: str
    bullet: bool


@dataclass
class _Entry:
    heading: str
    lines: list[str] = field(default_factory=list)
    start: str | None = None
    end: str | None = None
    is_current: bool = False
    duration: str | None = None

    def add(self, line: str) -> None:
        self.lines.append(line)


def _parse_point(text: str) -> str | None:
    year_match = re.search(r"\d{4}", text)
    year = int(year_match.group(0)) if year_match else 0
    if not 1960 <= year <= 2100:
        return None
    month_match = re.match(r"([A-Za-z]{3})", text.strip())
    if month_match:
        month = MONTHS.get(month_match.group(1).lower(), 1)
    else:
        slash = re.match(r"(\d{1,2})/", text.strip())
        month = int(slash.group(1)) if slash and 1 <= int(slash.group(1)) <= 12 else 1
    return f"{year:04d}-{month:02d}"


def _find_dates(line: str) -> tuple[str, str | None, bool, str] | None:
    """(start, end, is_current, matched text) for the first date range in a line."""
    match = DATE_RANGE.search(line)
    if match:
        start = _parse_point(match.group(1))
        is_current = not re.search(r"\d", match.group(2))
        end = None if is_current else _parse_point(match.group(2))
        if start and (is_current or (end and end >= start)):
            return start, end, is_current, match.group(0)
        return None
    match = SINCE.search(line)
    start = _parse_point(match.group(1)) if match else None
    return (start, None, True, match.group(0)) if start else None


def _split_sections(text: str) -> tuple[list[_Line], list[str]]:
    lines: list[_Line] = []
    found: list[str] = []
    section = "other"
    for raw in text.splitlines()[:MAX_LINES]:
        stripped = raw.strip()
        if not stripped:
            continue
        bullet = bool(BULLET.match(stripped))
        content = BULLET.sub("", stripped).strip()
        if not content:
            continue
        header = None
        if not bullet and len(content) <= 60:
            header = next((name for name, p in HEADER_PATTERNS.items() if p.match(content)), None)
        if header:
            section = header
            found.append(header)
            continue
        inline = INLINE_HEADER.match(content) if not bullet else None
        if inline:
            label = inline.group(1).lower()
            inline_section = INLINE_TO_SECTION.get(
                label, "certification" if label.startswith("cert") else "skills"
            )
            found.append(inline_section)
            # A labelled line stands on its own unless it already sits in that section.
            keep = content if inline_section == "project" else inline.group(2)
            lines.append(_Line(inline_section, keep, False))
            continue
        previous = lines[-1] if lines else None
        if (
            section == "skills"
            and previous
            and previous.section == "skills"
            and not bullet
            and ":" not in content
            and re.match(r"[^:,]{2,40}:", previous.text)
            and previous.text.count(",") >= 2
        ):
            # "Data: Python, SQL, Feature" + "Engineering": the list went on to the next line.
            previous.text = f"{previous.text} {content}"
            continue
        lines.append(_Line(section, content, bullet))
    return lines, list(dict.fromkeys(found))


def _strip_dates(line: str) -> str:
    cleaned = SINCE.sub("", DATE_RANGE.sub("", line))
    return re.sub(r"\(\s*\)", "", cleaned).strip(" ,|-–—•\t")


def _build_experience(lines: list[_Line], has_section: bool) -> list[_Entry]:
    entries: list[_Entry] = []
    previous: str | None = None
    for line in lines:
        if line.section != "experience":
            # Without an Experience heading, only an explicit role title line starts an entry.
            if (
                not has_section
                and line.section == "other"
                and not line.bullet
                and len(line.text) <= 100
                and ROLE_WORDS.search(line.text)
                and not DEGREE_WORDS.search(line.text)
            ):
                entry = _Entry(heading=_strip_dates(line.text))
                _apply_dates(entry, line.text)
                entry.add(line.text)
                entries.append(entry)
            continue

        dates = _find_dates(line.text)
        current = entries[-1] if entries else None
        looks_like_title = not line.bullet and len(line.text) <= 120 and bool(ROLE_WORDS.search(line.text))
        is_prose = line.text.rstrip().endswith(".")
        starts_entry = current is None or (dates and current.start is not None) or (
            looks_like_title and not is_prose and (current.start is not None or len(current.lines) > 2)
        )
        if starts_entry and not line.bullet and not (is_prose and not dates and current is not None):
            heading = _strip_dates(line.text)
            entry = _Entry(heading=heading)
            if dates and not heading and previous and current and current.lines and current.lines[-1] == previous:
                # "Title" on one line, dates alone on the next: move the title to the new entry.
                current.lines.pop()
                entry.heading = previous
                entry.add(previous)
            entries.append(entry)
            current = entry
        if current is None:
            current = _Entry(heading=_strip_dates(line.text))
            entries.append(current)
        if dates and current.start is None:
            _apply_dates(current, line.text)
        current.add(line.text)
        previous = None if line.bullet else line.text
    return entries[:MAX_ENTRIES]


def _apply_dates(entry: _Entry, line: str) -> None:
    dates = _find_dates(line)
    if dates:
        entry.start, entry.end, entry.is_current, entry.duration = dates


def _build_projects(lines: list[_Line]) -> list[_Entry]:
    entries: list[_Entry] = []
    for line in lines:
        if line.section != "project":
            continue
        is_prose = line.text.rstrip().endswith(".") or len(line.text) > 110
        is_stack_line = bool(re.match(r"^(?:tech(?:nologies|nology| stack)?|stack|tools|built with|using)\b", line.text, re.I))
        is_heading = not line.bullet and not is_prose and not is_stack_line
        if not entries or is_heading:
            entries.append(_Entry(heading=re.sub(r"^projects?\s*[:\-–]\s*", "", _strip_dates(line.text), flags=re.I)))
        entries[-1].add(line.text)
    return entries[:MAX_ENTRIES]


@dataclass
class ResumeLine:
    section: str  # experience, project or summary
    context: str | None  # The job or project it stands under.
    text: str
    bullet: bool


def resume_lines(text: str) -> list[ResumeLine]:
    """The sentences a person wrote about their work, with bullets that a PDF broke over several lines put together."""
    result: list[ResumeLine] = []
    context: dict[str, str] = {}
    open_line: ResumeLine | None = None  # The one the next line may continue.
    in_heading = False  # A title, its company and its dates often stand on lines of their own.
    for line in _split_sections(text)[0]:
        if line.section not in ("experience", "project", "summary"):
            open_line, in_heading = None, False
            continue
        continues = (
            open_line is not None and open_line.section == line.section and not line.bullet and not _find_dates(line.text)
            and (line.text[0].islower() or line.section == "summary"
                 or (len(open_line.text) > 60 and not open_line.text.endswith((".", ";", ":")) and not ROLE_WORDS.search(line.text)
                     and not (len(line.text.split()) <= 5 and line.text.istitle())))
        )
        if continues:
            open_line.text = f"{open_line.text} {line.text}"
        elif line.bullet or line.section == "summary" or (len(line.text.split()) >= 7 and not _find_dates(line.text)):
            open_line = ResumeLine(line.section, context.get(line.section), line.text, line.bullet)
            result.append(open_line)
            in_heading = False
        else:
            heading = _strip_dates(line.text)
            if heading:
                context[line.section] = f"{context[line.section]}, {heading}" if in_heading else heading
            open_line, in_heading = None, True
    return result


def _keep_best(evidence: list[SkillEvidence]) -> list[SkillEvidence]:
    """Trim sorted evidence, always keeping the best line from every section."""
    first = {e.section: i for i, e in reversed(list(enumerate(evidence)))}
    keep = set(first.values())
    for index in range(len(evidence)):
        if len(keep) >= MAX_EVIDENCE_PER_SKILL:
            break
        keep.add(index)
    return [evidence[i] for i in sorted(keep)]


class _ProfileBuilder:
    def __init__(self) -> None:
        self.evidence: dict[str, list[SkillEvidence]] = {}
        self.labels: dict[str, str] = {}

    def add(self, skill_id: str, matched: str, section: str, line: str, context: str | None, last_used: str | None):
        items = self.evidence.setdefault(skill_id, [])
        items.append(
            SkillEvidence(
                section=section,
                text=redact_contact_details(line)[:MAX_EVIDENCE_CHARS],
                matched_text=matched[:80],
                context=redact_contact_details(context)[:120] if context else None,
                last_used=last_used,
            )
        )
        self.labels.setdefault(skill_id, matched[:80])

    def scan(self, line: str, section: str, context: str | None = None, last_used: str | None = None) -> list[str]:
        found: list[str] = []
        for mention in find_skill_mentions(line, skill_list=section == "skills"):
            if mention.negated or mention.skill_id in found:
                continue
            found.append(mention.skill_id)
            self.add(mention.skill_id, mention.text, section, line, context, last_used)
        return found

    def build(self) -> list[SkillProfileItem]:
        taxonomy = get_taxonomy()
        profile = []
        for skill_id, evidence in self.evidence.items():
            sections = {e.section for e in evidence}
            confidence = max(SECTION_CONFIDENCE[s] for s in sections) + 0.04 * (len(sections) - 1)
            skill = taxonomy.get(skill_id)
            if skill is None:
                confidence = min(confidence, 0.5)
            evidence.sort(key=lambda e: (SECTION_CONFIDENCE[e.section], e.last_used or ""), reverse=True)
            profile.append(
                SkillProfileItem(
                    id=skill_id,
                    name=skill.name if skill else self.labels[skill_id],
                    category=taxonomy.category_of(skill_id),
                    technical=skill.technical if skill else True,
                    confidence=round(min(confidence, 0.98), 2),
                    last_used=max((e.last_used for e in evidence if e.last_used), default=None),
                    evidence=_keep_best(evidence),
                )
            )
        return sorted(profile, key=lambda p: (-p.confidence, p.name.lower()))


def _custom_skills(line: str) -> list[tuple[str, str]]:
    """Unknown entries of a comma-separated skills line, kept instead of silently dropped."""
    body = line.split(":", 1)[1] if re.match(r"^[\w &/]{2,30}:", line) else line
    parts = [p.strip(" .()") for p in re.split(r"[,;|•·]", body)]
    if len(parts) < 2:
        return []
    customs = []
    for part in parts:
        if not 2 <= len(part) <= 40 or len(part.split()) > 4 or find_skill_mentions(part, skill_list=True):
            continue
        skill_id = normalize_skill(part)
        if skill_id and skill_id == custom_skill_id(part):
            customs.append((skill_id, part))
    return customs


def legacy_skill_lists(skill_ids: list[str]) -> SkillsInfo:
    taxonomy = get_taxonomy()
    buckets: dict[str, list[str]] = {"technical": [], "tools": [], "languages": [], "frameworks": []}
    for skill_id in skill_ids:
        skill = taxonomy.get(skill_id)
        if skill is None:
            buckets["technical"].append(taxonomy.name_of(skill_id))
        elif skill.legacy_bucket:
            buckets[skill.legacy_bucket].append(skill.name.lower())
    return SkillsInfo(**{k: sorted(set(v)) for k, v in buckets.items()})


def extract_skills_from_text(text: str) -> SkillsInfo:
    ids = {m.skill_id for line in text.splitlines() for m in find_skill_mentions(line) if not m.negated}
    return legacy_skill_lists(sorted(ids))


def parse_resume_text(extracted: ExtractedDocument) -> ParsedResume:
    text = extracted.text
    lines, sections = _split_sections(text)
    first_lines = [line.strip() for line in text.splitlines() if line.strip()][:3]

    email = re.search(r"[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,120}\.[A-Za-z]{2,}", text)
    phone = re.search(r"(?<![\d/])(\+?\d[\d \-()]{7,18}\d)(?![\d/])", text)
    first = first_lines[0] if first_lines else ""
    has_name = bool(first) and "@" not in first and len(first.split()) <= 5 and not re.search(r"\d", first)
    personal = PersonalInfo(
        name=first[:80] if has_name else None,
        email=email.group(0) if email else None,
        phone=phone.group(0).strip() if phone else None,
    )

    experience_entries = _build_experience(lines, "experience" in sections)
    project_entries = _build_projects(lines)
    builder = _ProfileBuilder()

    experience = []
    for entry in experience_entries:
        # "present" stays symbolic so the stored result does not depend on today's date.
        # It also sorts after any YYYY-MM value.
        last_used = "present" if entry.is_current else entry.end
        used: list[str] = []
        for line in entry.lines:
            used += builder.scan(line, "experience", entry.heading or None, last_used)
        experience.append(
            ExperienceItem(
                title=(entry.heading or "Untitled role")[:120],
                duration=entry.duration,
                description=[redact_contact_details(line)[:500] for line in entry.lines][:30],
                skills_used=list(dict.fromkeys(used)),
                start=entry.start,
                end=entry.end,
                is_current=entry.is_current,
            )
        )

    projects = []
    for entry in project_entries:
        used = []
        for line in entry.lines:
            used += builder.scan(line, "project", entry.heading or None)
        projects.append(
            ProjectItem(
                name=(entry.heading or "Untitled project")[:120],
                description=redact_contact_details(" ".join(entry.lines))[:1000],
                technologies=list(dict.fromkeys(used)),
            )
        )

    covered = {line for entry in experience_entries for line in entry.lines}
    education: list[EducationItem] = []
    certifications: list[str] = []
    achievements: list[str] = []
    summary_lines: list[str] = []
    for index, line in enumerate(lines):
        if line.section in ("experience", "project"):
            continue
        if line.section == "skills":
            builder.scan(line.text, "skills")
            for skill_id, label in _custom_skills(line.text):
                builder.add(skill_id, label, "skills", line.text, None, None)
        elif line.section == "summary":
            builder.scan(line.text, "summary")
            summary_lines.append(line.text)
        elif line.section == "certification":
            builder.scan(line.text, "certification")
            certifications.append(redact_contact_details(line.text)[:200])
        elif line.section == "achievement":
            builder.scan(line.text, "other")
            achievements.append(redact_contact_details(line.text)[:300])
        elif line.text not in covered and not (index == 0 and has_name):
            builder.scan(line.text, "education" if line.section == "education" else "other")
        if line.section == "education" or (line.section == "other" and "education" not in sections):
            if DEGREE_WORDS.search(line.text) and len(education) < 6:
                year = re.findall(r"\b(?:19|20)\d{2}\b", line.text)
                education.append(
                    EducationItem(institution=line.text[:160], graduation_year=int(year[-1]) if year else None)
                )

    profile = builder.build()
    return ParsedResume(
        personal=personal,
        summary=redact_contact_details(" ".join(summary_lines))[:600] or None,
        skills=legacy_skill_lists([item.id for item in profile]),
        skill_profile=profile,
        experience=experience,
        education=education,
        projects=projects,
        certifications=certifications[:20],
        achievements=achievements[:20],
        source_metadata=SourceMetadata(
            page_count=extracted.page_count,
            extraction_method=extracted.extraction_method,
            parser_version=PARSER_VERSION,
            processing_mode=PROCESSING_MODE,
            taxonomy_version=get_taxonomy().version,
            sections_found=sections,
        ),
    )
