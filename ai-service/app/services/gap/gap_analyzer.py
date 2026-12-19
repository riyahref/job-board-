"""Candidate-facing gap analysis against a job or a role template."""
from datetime import date, datetime, timezone

from app.schemas.gap import EvidencedSkill, GapAnalysis, GapRecommendation, GapTarget, SkillGap
from app.schemas.job import ParsedJob, SkillRequirement
from app.schemas.matching import RequirementResult
from app.schemas.resume import ParsedResume
from app.services.matching.matching_engine import evaluate_requirements, experience_months, job_requirements
from app.services.skills.taxonomy import get_role_profiles, get_taxonomy
from app.versions import GAP_VERSION


class UnknownRoleError(ValueError):
    pass


# What a small, checkable piece of evidence looks like for each kind of skill.
ACTIONS = {
    "language": "Write a small program in {skill} that solves a problem you already know well, with tests, and publish it.",
    "framework": "Build one small working application with {skill} and describe what it does and what you decided.",
    "database": "Add {skill} to a project: design the data model, write the queries, and note one performance choice.",
    "cloud": "Deploy an existing project to {skill} and document which services you used and why.",
    "devops": "Use {skill} in an existing project and write down the setup and one problem it solved.",
    "tool": "Use {skill} in your next project and mention what you used it for.",
    "data_ml": "Complete one small project with {skill} on a public dataset and report how you evaluated the result.",
    "concept": "Study the fundamentals of {skill}, then apply them in a project where you can explain the trade-offs.",
    "non_technical": "Describe one specific situation where you used {skill} and what came of it.",
    "uncategorized": "Find out how this role uses {skill}, then add a small project or example that shows it.",
}


def _recommend(result: RequirementResult, gap_type: str, builds_on: list[str]) -> GapRecommendation:
    taxonomy = get_taxonomy()
    options = [taxonomy.name_of(o) for o in result.options]
    skill = options[0] if len(options) == 1 else f"one of {', '.join(options)}"
    wanted = "requires" if result.kind == "required" else "prefers"
    if gap_type == "listed_only":
        return GapRecommendation(
            action=f"Add an example of using {result.via or skill} to a job or project entry. Only include work you did.",
            reason=f"The target {wanted} {result.label}. Your resume names it but does not show it in use.",
            addresses=result.label,
        )
    action = ACTIONS.get(taxonomy.category_of(result.options[0]), ACTIONS["uncategorized"]).format(skill=skill)
    if builds_on:
        action = f"Start from what you know of {', '.join(builds_on)}. {action}"
    return GapRecommendation(
        action=action,
        reason=f"The target {wanted} {result.label}, and it was not found in your resume.",
        addresses=result.label,
    )


def _role_requirements(role: dict) -> list[SkillRequirement]:
    taxonomy = get_taxonomy()
    requirements = []
    for kind in ("required", "preferred"):
        for entry in role[kind]:
            options = entry if isinstance(entry, list) else [entry]
            requirements.append(
                SkillRequirement(
                    options=options,
                    label=" / ".join(taxonomy.name_of(o) for o in options),
                    kind=kind,
                    source="role_profile",
                )
            )
    return requirements


def analyze_gap(
    resume: ParsedResume, job: ParsedJob | None, role_id: str | None, as_of: date | None = None
) -> GapAnalysis:
    as_of = as_of or datetime.now(timezone.utc).date()
    limitations = [
        "Based only on what the resume says. A skill you have but did not write down appears as a gap.",
        "Recommendations are suggestions, not a guarantee of an interview or an offer.",
    ]
    if job is not None:
        target = GapTarget(type="job", title=job.title)
        requirements = job_requirements(job)
        minimum_years = job.experience_requirements.minimum_years
        limitations += job.warnings
    else:
        profiles = get_role_profiles()
        role = next((r for r in profiles["roles"] if r["id"] == role_id), None)
        if role is None:
            raise UnknownRoleError(role_id)
        target = GapTarget(type="role", title=role["title"], role_id=role["id"], notice=profiles["notice"])
        requirements = _role_requirements(role)
        minimum_years = None

    taxonomy = get_taxonomy()
    evidence: list[EvidencedSkill] = []
    gaps: list[SkillGap] = []
    for result in evaluate_requirements(requirements, resume, as_of):
        if result.status in ("matched", "implied"):
            evidence.append(
                EvidencedSkill(
                    skill=result.label,
                    kind=result.kind,
                    demonstrated=result.demonstrated,
                    via=result.via,
                    evidence=result.evidence,
                )
            )
            if result.demonstrated or result.kind == "preferred":
                continue
            gap_type, builds_on = "listed_only", []
        else:
            gap_type = "related_only" if result.status == "related" else "not_found"
            builds_on = result.via.split(", ") if result.status == "related" and result.via else []
        gaps.append(
            SkillGap(
                skill=result.label,
                kind=result.kind,
                type=gap_type,
                explanation=result.note or "",
                builds_on=builds_on,
                evidence=result.evidence,
                recommendation=_recommend(result, gap_type, builds_on),
            )
        )

    order = {"not_found": 0, "related_only": 1, "listed_only": 2}
    gaps.sort(key=lambda g: (g.kind != "required", order[g.type]))

    experience_note = None
    if minimum_years:
        years = experience_months(resume.experience, as_of) / 12
        experience_note = (
            f"The job asks for {minimum_years}+ years. The dated roles in your resume add up to {years:.1f}."
        )
    required = [r for r in requirements if r.kind == "required"]
    found = sum(1 for e in evidence if e.kind == "required")
    if not requirements:
        summary = "No recognizable skill requirements were found for this target, so there is nothing to compare."
    else:
        unmet = [g.skill for g in gaps if g.kind == "required" and g.type != "listed_only"]
        summary = f"Your resume shows {found} of {len(required)} required skills for {target.title}." + (
            f" Not found: {', '.join(unmet)}." if unmet else ""
        )
    return GapAnalysis(
        target=target,
        evidence=evidence,
        gaps=gaps,
        experience_note=experience_note,
        summary=summary,
        limitations=limitations,
        gap_version=GAP_VERSION,
        taxonomy_version=taxonomy.version,
    )
