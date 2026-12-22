"""Explainable candidate-job matching, version 2.

Properties the tests hold this to:
- deterministic for the same inputs and `as_of` date;
- naming more skills, in the skills list or in a role, never lowers the score. Adding a newer
  role can: a skill last used over five years before the latest role counts slightly less;
- only skills, experience length and project content are read. Name, contact details,
  location, education institution and graduation year never reach the score.
"""
from datetime import date, datetime, timezone

from app.schemas.job import ParsedJob, SkillRequirement
from app.schemas.matching import (
    DimensionScore,
    MatchConfidence,
    MatchDimensions,
    MatchEvaluationResult,
    Recommendation,
    RecommendJob,
    RequirementResult,
)
from app.schemas.resume import ParsedResume, SkillEvidence, SkillProfileItem
from app.services.matching.coverage import DEMONSTRATED, LISTED_ONLY, Coverage, cover_options
from app.services.skills.extractor import find_custom_skill, find_skill_mentions, normalize_skill
from app.services.skills.taxonomy import get_taxonomy
from app.versions import PROCESSING_MODE, SCORE_VERSION

WEIGHTS = {
    "required_skills": 0.55,
    "preferred_skills": 0.10,
    "experience_relevance": 0.25,
    "project_relevance": 0.10,
}
TITLE_WEIGHT = 2.0  # A "React Native Developer" needs React Native more than the other skills it lists.
YEARS_SHARE = 0.3  # Part of the experience dimension decided by stated years.
PROJECT_TARGET = 3  # Requirements a project portfolio must touch for full credit.
EARLY_CAREER_PROJECT_FACTOR = 0.8
STALE_AFTER_MONTHS = 60
STALE_FACTOR = 0.9
EARLY_CAREER = {"entry"}


def _months(point: str) -> int:
    year, month = point.split("-")
    return int(year) * 12 + int(month)


def experience_months(spans_or_roles: list, as_of: date) -> int:
    """Total months across dated roles, counting overlapping roles once."""
    today = as_of.year * 12 + as_of.month
    spans = []
    for item in spans_or_roles:
        if not item.start:
            continue
        end = today if item.is_current else (_months(item.end) if item.end else None)
        if end is not None and end >= _months(item.start):
            spans.append((_months(item.start), min(end, today) + 1))
    total, reach = 0, 0
    for start, end in sorted(spans):
        total += max(0, end - max(start, reach))
        reach = max(reach, end)
    return total


def _latest_activity(resume: ParsedResume, as_of: date) -> int | None:
    if any(e.is_current for e in resume.experience):
        return as_of.year * 12 + as_of.month
    return max((_months(e.end) for e in resume.experience if e.end), default=None)


def skill_strengths(resume: ParsedResume, as_of: date, sections: set[str] | None = None) -> dict[str, float]:
    """Evidence factor per skill, optionally counting only evidence from given sections."""
    latest = _latest_activity(resume, as_of)
    strengths: dict[str, float] = {}
    for item in resume.skill_profile:
        evidence = [e for e in item.evidence if sections is None or e.section in sections]
        if not evidence:
            continue
        factor = DEMONSTRATED if any(e.section in ("experience", "project") for e in evidence) else LISTED_ONLY
        dated = [e.last_used for e in evidence if e.last_used]
        undated_use = any(e.section != "experience" or not e.last_used for e in evidence)
        # Measured from the candidate's own latest role, not from today, so a career break costs nothing.
        if dated and latest and not undated_use and "present" not in dated:
            if latest - _months(max(dated)) > STALE_AFTER_MONTHS:
                factor *= STALE_FACTOR
        strengths[item.id] = factor
    if not resume.skill_profile and sections is None:
        # Analyses stored by parser v1 only have flat lists.
        flat = resume.skills.technical + resume.skills.tools + resume.skills.languages + resume.skills.frameworks
        strengths = {sid: LISTED_ONLY for label in flat if (sid := normalize_skill(label))}
    return strengths


def job_requirements(job: ParsedJob) -> list[SkillRequirement]:
    if job.requirements:
        return job.requirements
    taxonomy = get_taxonomy()
    result = []
    for kind, labels in (("required", job.required_skills), ("preferred", job.preferred_skills)):
        for label in labels:
            sid = normalize_skill(label)
            if sid:
                result.append(
                    SkillRequirement(options=[sid], label=taxonomy.name_of(sid), kind=kind, source="requirements")
                )
    return result


def with_named_skills(resume: ParsedResume, requirements: list[SkillRequirement]) -> ParsedResume:
    """Credit required skills outside the taxonomy that the resume names in its own text.

    The parser cannot know that an unfamiliar word in a sentence is a skill. Once a job asks
    for it by name, a literal mention can be found, and reporting it as missing would be wrong.
    """
    known = {item.id for item in resume.skill_profile}
    wanted = {o for r in requirements for o in r.options if o.startswith("custom:")} - known
    if not wanted:
        return resume
    lines: list[tuple[str, str, str | None, str | None]] = []
    for job in resume.experience:
        last_used = "present" if job.is_current else job.end
        lines += [("experience", text, job.title, last_used) for text in job.description]
    lines += [("project", p.description or "", p.name, None) for p in resume.projects]
    lines += [("summary", resume.summary or "", None, None)]
    lines += [("certification", text, None, None) for text in resume.certifications]

    added = []
    for skill_id in sorted(wanted):
        evidence = [
            SkillEvidence(section=section, text=text[:240], matched_text=found[:80], context=context, last_used=last_used)
            for section, text, context, last_used in lines
            if (found := find_custom_skill(text, skill_id))
        ][:3]
        if evidence:
            added.append(
                SkillProfileItem(
                    id=skill_id, name=evidence[0].matched_text, category="uncategorized", technical=True,
                    confidence=0.5, last_used=None, evidence=evidence,
                )
            )
    return resume.model_copy(update={"skill_profile": [*resume.skill_profile, *added]}) if added else resume


def _evidence_for(resume: ParsedResume, coverage: Coverage) -> list[SkillEvidence]:
    by_id = {item.id: item for item in resume.skill_profile}
    found = [e for sid in coverage.via[:2] if sid in by_id for e in by_id[sid].evidence]
    return found[:3]


def evaluate_requirements(
    requirements: list[SkillRequirement], resume: ParsedResume, as_of: date
) -> list[RequirementResult]:
    resume = with_named_skills(resume, requirements)
    taxonomy = get_taxonomy()
    strengths = skill_strengths(resume, as_of)
    applied = skill_strengths(resume, as_of, {"experience", "project"})
    results = []
    for requirement in requirements:
        coverage = cover_options(requirement.options, strengths, taxonomy)
        via = ", ".join(taxonomy.name_of(s) for s in coverage.via[:3]) or None
        demonstrated = coverage.status in ("matched", "implied") and any(s in applied for s in coverage.via)
        note = None
        if coverage.status == "implied":
            note = f"Not named directly. {via} normally involves {requirement.label}."
        elif coverage.status == "related":
            note = f"Not found. {via} is related experience, not the same skill."
        elif coverage.status == "missing":
            note = "Not found in the resume. This can mean it is missing or only that it was not written down."
        elif not demonstrated:
            note = "Listed, but no job or project entry shows it in use."
        results.append(
            RequirementResult(
                label=requirement.label,
                kind=requirement.kind,
                options=requirement.options,
                status=coverage.status,
                credit=round(coverage.credit, 3),
                via=via,
                demonstrated=demonstrated,
                evidence=_evidence_for(resume, coverage),
                note=note,
            )
        )
    return results


def title_skills(job: ParsedJob) -> set[str]:
    return {m.skill_id for m in find_skill_mentions(job.title or "", skill_list=True)}


def _weighted_mean(credits: list[tuple[list[str], float]], in_title: set[str]) -> float:
    """Average credit, where a requirement named in the job title counts more. Takes (options, credit) pairs."""
    weights = [TITLE_WEIGHT if in_title.intersection(options) else 1.0 for options, _ in credits]
    return sum(w * credit for w, (_, credit) in zip(weights, credits)) / sum(weights) if credits else 0.0


def _coverage_share(requirements: list[SkillRequirement], strengths: dict[str, float], in_title: set[str]) -> float:
    taxonomy = get_taxonomy()
    return _weighted_mean([(r.options, cover_options(r.options, strengths, taxonomy).credit) for r in requirements], in_title)


def _mean(results: list[RequirementResult], in_title: set[str]) -> float:
    return _weighted_mean([(r.options, r.credit) for r in results], in_title)


def _confidence(resume: ParsedResume, job: ParsedJob, requirements: list[SkillRequirement]) -> MatchConfidence:
    score, factors = 1.0, []

    def lower(amount: float, reason: str) -> None:
        nonlocal score
        score -= amount
        factors.append(reason)

    required = [r for r in requirements if r.kind == "required"]
    if not required:
        lower(0.5, "The job posting states no recognizable required skills.")
    elif job.warnings or all(r.source == "description" for r in required):
        lower(0.25, "Required skills were inferred from the description, not stated as requirements.")
    elif len(required) < 3:
        lower(0.1, "The job posting states fewer than three required skills.")
    unknown = [r.label for r in required if all(o.startswith("custom:") for o in r.options)]
    if unknown:
        lower(0.1, f"Some requirements are outside the skill taxonomy: {', '.join(unknown[:5])}.")

    if len(resume.skill_profile) < 3:
        lower(0.3, "Few recognizable skills were found in the resume.")
    if not resume.experience and not resume.projects:
        lower(0.25, "No experience or project entries could be read from the resume.")
    elif resume.experience and not any(e.start for e in resume.experience):
        lower(0.1, "Experience dates could not be read.")
    if not resume.source_metadata.sections_found:
        lower(0.1, "The resume has no recognizable section headings.")

    score = round(max(0.05, score), 2)
    level = "high" if score >= 0.8 else "medium" if score >= 0.5 else "low"
    return MatchConfidence(level=level, score=score, factors=factors)


def evaluate_match(resume: ParsedResume, job: ParsedJob, as_of: date | None = None) -> MatchEvaluationResult:
    as_of = as_of or datetime.now(timezone.utc).date()
    requirements = job_requirements(job)
    resume = with_named_skills(resume, requirements)
    results = evaluate_requirements(requirements, resume, as_of)
    required = [r for r in results if r.kind == "required"]
    preferred = [r for r in results if r.kind == "preferred"]
    # Experience and projects are judged against what the job needs, or wants if it states no needs.
    core = [r for r in requirements if r.kind == "required"] or requirements

    in_title = title_skills(job)
    in_experience = _coverage_share(core, skill_strengths(resume, as_of, {"experience"}), in_title)
    in_projects = _coverage_share(core, skill_strengths(resume, as_of, {"project"}), in_title)
    early_career = job.seniority in EARLY_CAREER or job.employment_type == "internship"

    experience_score = in_experience
    experience_note = None
    if early_career and in_projects * EARLY_CAREER_PROJECT_FACTOR > experience_score:
        experience_score = in_projects * EARLY_CAREER_PROJECT_FACTOR
        experience_note = "Early-career role: project work counts towards experience."
    min_years = job.experience_requirements.minimum_years
    years = experience_months(resume.experience, as_of) / 12
    if min_years:
        measured = f"{years:.1f} years of dated experience found, all roles together; the job asks for {min_years}+."
        if experience_score > 0:
            experience_score = (1 - YEARS_SHARE) * experience_score + YEARS_SHARE * min(1.0, years / min_years)
        else:
            # Years in unrelated work are not relevant experience.
            measured += " None of it shows the required skills, so it was not counted."
        experience_note = f"{experience_note} {measured}" if experience_note else measured

    touched = min(PROJECT_TARGET, len(core)) or 1
    project_score = min(1.0, in_projects * len(core) / touched)
    project_note = None
    if in_experience > project_score:
        # Work experience is at least as good a demonstration as a side project.
        project_score = in_experience
        project_note = "Demonstrated through work experience."

    raw = {
        "required_skills": _mean(required, in_title),
        "preferred_skills": _mean(preferred, in_title),
        "experience_relevance": experience_score,
        "project_relevance": project_score,
    }
    # Only what the JOB leaves unspecified is dropped. Gaps in the resume are never hidden this way.
    applicable = {
        "required_skills": bool(required),
        "preferred_skills": bool(preferred),
        "experience_relevance": bool(core),
        "project_relevance": bool(core),
    }
    total = sum(WEIGHTS[k] for k in WEIGHTS if applicable[k])
    weights = {k: (WEIGHTS[k] / total if applicable[k] else 0.0) for k in WEIGHTS}
    overall = round(100 * sum(raw[k] * weights[k] for k in WEIGHTS), 2)
    scored = bool(requirements) and bool(resume.skill_profile or skill_strengths(resume, as_of))

    confidence = _confidence(resume, job, requirements)
    taxonomy = get_taxonomy()

    def dimension(key: str, **extra) -> DimensionScore:
        return DimensionScore(
            score=round(raw[key] * 100, 2), weight=round(weights[key], 4), applicable=applicable[key], **extra
        )

    def met(items: list[RequirementResult]) -> list[str]:
        return [r.label.lower() for r in items if r.status in ("matched", "implied")]

    def unmet(items: list[RequirementResult]) -> list[str]:
        return [r.label.lower() for r in items if r.status in ("related", "missing")]

    core_ids = {o for r in core for o in r.options}

    def relevant(skills: list[str]) -> bool:
        have = {s: 1.0 for s in skills}
        return any(cover_options([o], have, taxonomy).status in ("matched", "implied") for o in core_ids)

    relevant_roles = [e.title for e in resume.experience if e.title and relevant(e.skills_used)][:5]
    relevant_projects = [p.name for p in resume.projects if p.name and relevant(p.technologies)][:5]

    strengths = []
    shown = [r.label for r in required if r.demonstrated]
    if shown:
        strengths.append(f"Shown in use at work or in projects: {', '.join(shown)}.")
    listed = [r.label for r in required if r.status in ("matched", "implied") and not r.demonstrated]
    if listed:
        strengths.append(f"Listed without an example: {', '.join(listed)}.")
    if relevant_roles:
        strengths.append(f"Roles that used the required skills: {'; '.join(relevant_roles)}.")

    recommendations = []
    if listed:
        recommendations.append(f"Add an example of using {', '.join(listed)}.")
    missing = [r.label for r in required if r.status in ("related", "missing")]
    if missing:
        recommendations.append(f"If you have used {', '.join(missing)}, say where. Otherwise these are areas to build.")

    limitations = [
        f"Rule-based comparison ({SCORE_VERSION}) of written evidence. No language model was used.",
        "A skill reported as missing may simply not be mentioned in the resume.",
        "Weights are design choices and have not been calibrated against hiring outcomes.",
        *([f"Skills named in the job title count {TITLE_WEIGHT:g} times as much."] if in_title & core_ids else []),
        *job.warnings,
    ]

    met_count = len(met(required))
    if scored:
        explanation = (
            f"Compatibility estimate {overall:.0f}/100 ({confidence.level} confidence). "
            f"{met_count} of {len(required)} required skills found"
            f"{f', {len(shown)} of them shown in use' if shown else ''}. "
            f"Not found: {', '.join(missing) if missing else 'none'}."
        )
    else:
        overall = 0.0
        explanation = (
            "There is not enough information to estimate compatibility: "
            + ("no recognizable skills in the job posting." if not requirements else "no recognizable skills in the resume.")
        )

    return MatchEvaluationResult(
        status="scored" if scored else "insufficient_data",
        overall_score=overall,
        score_version=SCORE_VERSION,
        taxonomy_version=taxonomy.version,
        processing_mode=PROCESSING_MODE,
        dimensions=MatchDimensions(
            required_skills=dimension("required_skills", matched=met(required), missing=unmet(required)),
            preferred_skills=dimension("preferred_skills", matched=met(preferred), missing=unmet(preferred)),
            experience_relevance=dimension("experience_relevance", evidence=relevant_roles, note=experience_note),
            project_relevance=dimension("project_relevance", evidence=relevant_projects, note=project_note),
        ),
        requirements=results,
        confidence=confidence,
        strengths=strengths,
        skill_gaps=unmet(required),
        recommendations=recommendations,
        limitations=limitations,
        explanation=explanation,
        as_of=as_of,
        generated_at=datetime.now(timezone.utc).isoformat(),
    )


def recommend_jobs(
    resume: ParsedResume, jobs: list[RecommendJob], limit: int, as_of: date | None = None
) -> list[Recommendation]:
    """Best jobs first, with the same score `evaluate_match` gives. Jobs with no required skill found are left out."""
    found = []
    for job in jobs:
        match = evaluate_match(resume, job.parsed_job, as_of)
        required = [r for r in match.requirements if r.kind == "required"]
        matched = [r.label for r in required if r.status in ("matched", "implied")]
        if match.status != "scored" or not matched:
            continue
        found.append(
            Recommendation(
                ref=job.ref,
                overall_score=match.overall_score,
                confidence=match.confidence.level,
                matched=matched,
                missing=[r.label for r in required if r.label not in matched],
                explanation=match.explanation,
            )
        )
    return sorted(found, key=lambda r: (-r.overall_score, r.ref))[:limit]
