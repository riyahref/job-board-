"""Turns a job posting into explicit required and preferred skill requirements."""
import re

from app.schemas.job import ExperienceRequirements, JobParseRequest, ParsedJob, SkillRequirement
from app.services.skills.extractor import Mention, find_skill_mentions, normalize_skill
from app.services.skills.taxonomy import get_taxonomy
from app.versions import PARSER_VERSION, PROCESSING_MODE

PREFERRED_CUE = re.compile(
    r"\b(?:nice[- ]to[- ]haves?|good[- ]to[- ]haves?|(?:is |are |as )?(?:a |an )?(?:big |strong |definite )?(?:plus|bonus|advantage)(?:es)?|"
    r"preferred|preferably|desirable|desired|ideally|optional(?:ly)?)\b",
    re.IGNORECASE,
)
REQUIRED_CUE = re.compile(
    r"\b(?:must[- ]haves?|must|required?|requirements?|mandatory|essential|you have|minimum)\b", re.IGNORECASE
)
PREFERRED_HEADER = re.compile(
    r"^(?:nice[- ]to[- ]haves?|good[- ]to[- ]haves?|preferred(?: (?:skills|qualifications))?|bonus(?: points| skills)?|"
    r"desirable(?: skills)?|plus(?:es)?)\s*:?$",
    re.IGNORECASE,
)
REQUIRED_HEADER = re.compile(
    r"^(?:requirements?|required(?: (?:skills|qualifications))?|must[- ]haves?|qualifications|minimum qualifications|"
    r"what (?:we(?:'re| are) looking for|you(?:'ll| will) need))\s*:?$",
    re.IGNORECASE,
)
NEUTRAL_HEADER = re.compile(r"^(?:about.*|responsibilities|what you(?:'ll| will) do|benefits|perks|the role)\s*:?$", re.IGNORECASE)

YEARS_RANGE = re.compile(r"\b(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b", re.IGNORECASE)
YEARS_MIN = re.compile(r"\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b", re.IGNORECASE)
EXPERIENCE_WORD = re.compile(r"\b(?:experience|exp|background|hands[- ]on|professional|working|building)\b", re.IGNORECASE)
COMPANY_AGE = re.compile(r"\b(?:we have|we've|our company|founded|in business|history|over the (?:last|past))\b", re.IGNORECASE)


EXAMPLES = re.compile(r"\s*[(,]?\s*(?:such as|like|e\.g\.,?|for example,?)\s*", re.IGNORECASE)

# Phrases around the name of a skill: "Some experience with Solidity", "Figma skills".
SKILL_PHRASE = re.compile(
    r"^(?:(?:some|strong|good|solid|basic|proven|deep|hands[- ]on|working|practical|professional)\s+)*"
    r"(?:(?:experience|knowledge|understanding|familiarity|proficiency|expertise|skills?)\s+(?:of|with|in)\s+)?",
    re.IGNORECASE,
)
SKILL_PHRASE_END = re.compile(r"\s+(?:experience|knowledge|skills?|expertise|proficiency|basics)$", re.IGNORECASE)
# Words that show a line is about the person, the contract or the work and does not name a skill.
NOT_A_SKILL = re.compile(
    r"\b(?:a|an|the|to|of|for|on|at|with|from|your|our|you|we|us|i|is|are|be|no|not|without|years?|yrs?|months?|degree|diploma|bachelor\S*|"
    r"master\S*|ph\.?d|graduates?|students?|shifts?|hours?|time|weekends?|travel|office|remote|hybrid|relocat\w*|visa|permit|licen[cs]e|"
    r"salary|portfolio|resume|cv|english|fluent|fluency|native|attitude|motivated|passion\w*|learner|player|thinker|willing\w*|able|ability|"
    r"interest\w*|comfortable|curious|clear|friendly|reliable|similar|etc|background|immediate\w*|joiners?|citizen\w*)\b|\d{3,}",
    re.IGNORECASE,
)


KNOWN = "\0"


def _unknown_skills(clause: str) -> list[list[str]]:
    """Names in a requirement line that the taxonomy does not have, as `custom:` ids.

    Leaving them out would let a job for a Solidity developer look like a perfect fit on TypeScript alone.
    """
    # Known names become a mark first, so that "CI/CD" and "A/B testing" are not cut at the slash.
    text = clause
    for m in sorted(find_skill_mentions(clause, skill_list=True), key=lambda m: -m.start):
        text = f"{text[: m.start]}{KNOWN}{text[m.end:]}"
    text = PREFERRED_CUE.sub(" ", REQUIRED_CUE.sub(" ", text)).replace("&", " and ")
    text = re.sub(r"\([^)]*\)", " ", text).strip(" .:;,-•*")
    parts = [p for p in re.split(r"\s*(?:,|/|\band\b|\bor\b)\s*", text, flags=re.IGNORECASE) if p]
    names = []
    for part in parts:
        if KNOWN in part:
            names.append(None)
            continue
        name = SKILL_PHRASE_END.sub("", SKILL_PHRASE.sub("", part.strip())).strip(" .:;-")
        words = name.split()
        # Inside a longer line only capitalized names count; a short line of its own is a name as it stands.
        is_name = 1 <= len(words) <= 3 and len(name) > 1 and not NOT_A_SKILL.search(name)
        if is_name and (len(parts) == 1 or re.search(r"[A-Z]", name)):
            names.append(normalize_skill(name))
    is_choice = re.search(r"\bor\b|/", text, re.IGNORECASE)
    if is_choice and None in names:
        return []  # An alternative to a skill we do know.
    found = [n for n in names if n and n.startswith("custom:")]
    return [found] if is_choice and found else [[n] for n in found]


def _groups(line: str, mentions: list[Mention]) -> list[list[str]]:
    """Join skills that the text offers as alternatives: "AWS, GCP or Azure", "React/Vue"."""
    groups: list[list[str]] = []
    run: list[str] = []
    run_is_choice = False

    def close() -> None:
        nonlocal run, run_is_choice
        if run:
            groups.extend([run] if run_is_choice else [[s] for s in run])
        run, run_is_choice = [], False

    previous: Mention | None = None
    for mention in mentions:
        gap = line[previous.end: mention.start] if previous else ""
        if previous and EXAMPLES.fullmatch(gap):
            # "Message queues such as RabbitMQ": either will do. What was listed before stays as it is.
            last = run.pop()
            close()
            run, run_is_choice = [last], True
        elif previous and re.fullmatch(r"\s*(?:,|/|,?\s*(?:or|and/or))\s*", gap, re.IGNORECASE):
            if re.search(r"or|/", gap, re.IGNORECASE):
                run_is_choice = True
        else:
            close()
        run.append(mention.skill_id)
        previous = mention
    close()
    return [list(dict.fromkeys(g)) for g in groups]


def _years(lines: list[tuple[str, str]]) -> ExperienceRequirements:
    """Overall years asked for. Company-history sentences do not count."""
    for text, source in sorted(lines, key=lambda item: item[1] != "requirements"):
        if COMPANY_AGE.search(text):
            continue
        in_context = source == "requirements" or EXPERIENCE_WORD.search(text)
        span = YEARS_RANGE.search(text)
        if span and in_context and int(span.group(1)) <= int(span.group(2)) <= 40:
            return ExperienceRequirements(minimum_years=int(span.group(1)), maximum_years=int(span.group(2)))
        single = YEARS_MIN.search(text)
        if single and in_context and int(single.group(1)) <= 40:
            return ExperienceRequirements(minimum_years=int(single.group(1)))
    return ExperienceRequirements()


def parse_job_description(req: JobParseRequest) -> ParsedJob:
    taxonomy = get_taxonomy()
    collected: list[SkillRequirement] = []

    def add(options: list[str], kind: str, source: str, evidence: str | None) -> None:
        label = " / ".join(taxonomy.name_of(o) for o in options)
        collected.append(
            SkillRequirement(
                options=options[:20], label=label, kind=kind, source=source, evidence=(evidence or "")[:240] or None
            )
        )

    for label in req.skills:
        skill_id = normalize_skill(label)
        if skill_id:
            add([skill_id], "required", "recruiter_skills", label)

    description_lines = [
        part.strip() for raw in req.description.splitlines() for part in re.split(r"(?<=[.!?;])\s+", raw) if part.strip()
    ]
    text_lines = [(line, "requirements") for line in req.requirements] + [
        (line, "description") for line in description_lines
    ]

    mode: str | None = None
    current_source = None
    for line, source in text_lines:
        if source != current_source:
            mode, current_source = None, source
        heading = line.strip(" -•*")
        if PREFERRED_HEADER.match(heading):
            mode = "preferred"
            continue
        if REQUIRED_HEADER.match(heading):
            mode = "required"
            continue
        if NEUTRAL_HEADER.match(heading):
            mode = None
            continue
        # "Python is required, Go is a plus" carries both kinds, so decide per clause.
        for clause in re.split(r"[;.]\s|,\s+(?=[^,]*\b(?:is|are|would be)\b[^,]*\b(?:plus|bonus|preferred|required|advantage)\b)|\bbut\b", line):
            mentions = [m for m in find_skill_mentions(clause, skill_list=source == "requirements") if not m.negated]
            unknown = _unknown_skills(clause) if source == "requirements" else []
            if not mentions and not unknown:
                continue
            if PREFERRED_CUE.search(clause):
                kind = "preferred"
            elif REQUIRED_CUE.search(clause):
                kind = "required"
            elif mode:
                kind = mode
            else:
                kind = "required" if source == "requirements" else "mentioned"
            for options in _groups(clause, mentions) + unknown:
                add(options, "preferred" if kind == "mentioned" else kind, source, clause.strip())

    for mention in find_skill_mentions(req.title):
        add([mention.skill_id], "required", "requirements", req.title)

    warnings: list[str] = []
    requirements = _deduplicate(collected)
    if requirements and not any(r.kind == "required" for r in requirements):
        # Nothing was stated as required; the description is the only signal there is.
        requirements = [r.model_copy(update={"kind": "required"}) for r in requirements]
        warnings.append("No skills were stated as required, so skills mentioned in the description were used.")
    if not requirements:
        warnings.append("No recognizable skills were found in this job posting.")

    def flat(kind: str) -> list[str]:
        return sorted({taxonomy.name_of(o).lower() for r in requirements if r.kind == kind for o in r.options})

    required, preferred = flat("required"), flat("preferred")
    return ParsedJob(
        title=req.title.strip(),
        seniority=req.experience_level,
        required_skills=required,
        preferred_skills=preferred,
        requirements=requirements,
        responsibilities=req.requirements[:10],
        experience_requirements=_years(text_lines),
        technologies=sorted(set(required + preferred)),
        employment_type=req.job_type,
        parser_version=PARSER_VERSION,
        processing_mode=PROCESSING_MODE,
        taxonomy_version=taxonomy.version,
        warnings=warnings,
    )


def _deduplicate(items: list[SkillRequirement]) -> list[SkillRequirement]:
    """One entry per skill: stated beats inferred, required beats preferred."""
    required_first = sorted(items, key=lambda r: (r.kind != "required", r.source == "description"))
    recruiter_listed = {r.options[0] for r in items if r.source == "recruiter_skills"}
    result: list[SkillRequirement] = []
    seen: set[str] = set()
    for item in required_first:
        if len(item.options) > 1:
            # The recruiter already listed one of the alternatives as required in its own right.
            if set(item.options) & recruiter_listed or set(item.options) <= seen:
                continue
        elif item.options[0] in seen:
            continue
        seen.update(item.options)
        result.append(item)
    return result
