"""Concept search: query understanding and ranking over the skill taxonomy.

This finds differently worded but related skills ("distributed systems" -> Kafka,
microservices). It is not embedding search and does not understand free text beyond
the taxonomy; leftover words are matched literally.
"""
import re
from datetime import datetime, timezone

from app.schemas.job import SkillRequirement
from app.schemas.search import (
    QueryFilters,
    QueryUnderstanding,
    RankDocument,
    RankedDocument,
    RankedRequirement,
    RankRequest,
)
from app.services.matching.coverage import DEMONSTRATED, LISTED_ONLY, cover_options
from app.services.matching.matching_engine import experience_months
from app.services.parsing.job_parser import PREFERRED_CUE, _groups
from app.services.skills.extractor import find_skill_mentions
from app.services.skills.taxonomy import get_taxonomy
from app.versions import SEARCH_VERSION

STOP_WORDS = frozenset(
    "a an the and or but of in on at to for from with without who whom that which have has had is are was were be been "
    "i me my we our you your they their find show search looking look need want get give list candidates candidate people "
    "person engineers engineer developers developer jobs job roles role position positions work worked working works "
    "experience experienced experiences skill skills using use used uses build built building builds know knows knowledge "
    "good strong some any all also years year yrs plus more than least at over minimum ideally preferably preferred "
    "do does did can could should would not no don't projects project created made hands-on familiar expertise".split()
)
LEVELS = {
    "entry": r"entry[- ]level|junior|fresher|freshers|graduate",
    "mid": r"mid[- ]level|intermediate",
    "senior": r"senior",
    "lead": r"lead|principal|staff",
}
JOB_TYPES = {
    "internship": r"internships?|interns?",
    "contract": r"contract|freelance",
    "part-time": r"part[- ]time",
    "full-time": r"full[- ]time",
}
EXCLUDED_CUE = re.compile(r"\b(?:no|not|without|excluding|except)\b[\w\s,/]*$", re.IGNORECASE)
PROJECT_CUE = re.compile(r"\b(?:projects?|portfolio|built|side[- ]projects?)\b", re.IGNORECASE)
YEARS = re.compile(r"\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b", re.IGNORECASE)

TEXT_SHARE = 0.15
PROJECT_FOCUS_FACTOR = 0.85  # Applied when a project was asked for but the skill was used elsewhere.
YEARS_FACTOR_FLOOR = 0.7


def expand_skill_ids(skill_ids: set[str]) -> set[str]:
    """Skills whose presence could satisfy any of `skill_ids`, directly or partly."""
    taxonomy = get_taxonomy()
    expanded = set(skill_ids)
    for skill in taxonomy.skills.values():
        if skill.implies & skill_ids or skill.related & skill_ids:
            expanded.add(skill.id)
    return expanded


def understand_query(query: str) -> QueryUnderstanding:
    taxonomy = get_taxonomy()
    text = re.sub(r"\s+", " ", query).strip()
    requirements: list[SkillRequirement] = []
    excluded: list[str] = []
    seen: set[str] = set()
    consumed = list(text)

    offset = 0
    for clause in re.split(r"(?<=[;])|(?=\b(?:but|ideally|preferably)\b)", text):
        mentions = find_skill_mentions(clause, skill_list=True)
        for m in mentions:
            for i in range(offset + m.start, offset + m.end):
                consumed[i] = " "
        negative = [m for m in mentions if m.negated or EXCLUDED_CUE.search(clause[: m.start])]
        excluded += [m.skill_id for m in negative]
        wanted = [m for m in mentions if m not in negative]
        kind = "preferred" if PREFERRED_CUE.search(clause) else "required"
        for options in _groups(clause, wanted):
            options = [o for o in options if o not in seen and o not in excluded]
            if not options:
                continue
            seen.update(options)
            requirements.append(
                SkillRequirement(
                    options=options,
                    label=" / ".join(taxonomy.name_of(o) for o in options),
                    kind=kind,
                    source="query",
                )
            )
        offset += len(clause)

    rest = "".join(consumed)
    filters = QueryFilters()
    years = YEARS.search(rest)
    if years and int(years.group(1)) <= 40:
        filters.minimum_years = int(years.group(1))
        rest = YEARS.sub(" ", rest)
    if re.search(r"\bremote(?:ly)?\b|\bwork from home\b", rest, re.IGNORECASE):
        filters.is_remote = True
        rest = re.sub(r"\bremote(?:ly)?\b|\bwork from home\b", " ", rest, flags=re.IGNORECASE)
    for value, pattern in LEVELS.items():
        if re.search(rf"\b(?:{pattern})\b", rest, re.IGNORECASE):
            filters.experience_level = value
            rest = re.sub(rf"\b(?:{pattern})\b", " ", rest, flags=re.IGNORECASE)
            break
    for value, pattern in JOB_TYPES.items():
        if re.search(rf"\b(?:{pattern})\b", rest, re.IGNORECASE):
            filters.job_type = value
            rest = re.sub(rf"\b(?:{pattern})\b", " ", rest, flags=re.IGNORECASE)
            break

    words = re.findall(r"[A-Za-z][A-Za-z0-9+#-]{2,}", rest)
    terms = list(dict.fromkeys(w.lower() for w in words if w.lower() not in STOP_WORDS))[:12]
    return QueryUnderstanding(
        requirements=requirements,
        excluded_skills=list(dict.fromkeys(excluded)),
        filters=filters,
        project_focus=bool(PROJECT_CUE.search(text)),
        text_terms=terms,
        expanded_skill_ids=sorted(expand_skill_ids({o for r in requirements for o in r.options})),
        search_version=SEARCH_VERSION,
        taxonomy_version=taxonomy.version,
    )


def _rank_one(request: RankRequest, doc: RankDocument) -> RankedDocument | None:
    taxonomy = get_taxonomy()
    skills = set(doc.skills)
    if skills & set(request.excluded_skills):
        return None
    demonstrated, projects = set(doc.demonstrated), set(doc.project_skills)
    strengths = {}
    for sid in skills:
        factor = DEMONSTRATED if sid in demonstrated else LISTED_ONLY
        if request.project_focus and projects and sid not in projects:
            factor *= PROJECT_FOCUS_FACTOR
        strengths[sid] = factor

    weighted = total = 0.0
    details = []
    for requirement in request.requirements:
        coverage = cover_options(requirement.options, strengths, taxonomy)
        weight = 1.0 if requirement.kind == "required" else 0.4
        weighted += weight * coverage.credit
        total += weight
        details.append(
            RankedRequirement(
                label=requirement.label,
                kind=requirement.kind,
                status=coverage.status,
                via=[taxonomy.name_of(s) for s in coverage.via[:4]],
                via_ids=list(coverage.via[:4]),
                demonstrated=any(s in demonstrated for s in coverage.via),
            )
        )

    # Skills outside the taxonomy cannot become requirements, but their names can still be compared.
    customs = " ".join(s.removeprefix("custom:").replace("-", " ") for s in doc.skills if s.startswith("custom:"))
    text = f"{doc.text} {customs}".lower()
    matched_terms = [t for t in request.text_terms if re.search(rf"\b{re.escape(t)}", text)]
    text_score = len(matched_terms) / len(request.text_terms) if request.text_terms else None
    if total and text_score is not None:
        score = (1 - TEXT_SHARE) * weighted / total + TEXT_SHARE * text_score
    elif total:
        score = weighted / total
    else:
        score = text_score or 0.0
    if request.minimum_years:
        months = experience_months(doc.experience, datetime.now(timezone.utc).date())
        reached = min(1.0, months / 12 / request.minimum_years)
        score *= YEARS_FACTOR_FLOOR + (1 - YEARS_FACTOR_FLOOR) * reached
    if score <= 0:
        return None
    return RankedDocument(
        ref=doc.ref, relevance=round(score * 100, 2), requirements=details, matched_terms=matched_terms
    )


def rank_documents(request: RankRequest) -> list[RankedDocument]:
    ranked = [r for doc in request.documents if (r := _rank_one(request, doc))]
    return sorted(ranked, key=lambda r: (-r.relevance, r.ref))
