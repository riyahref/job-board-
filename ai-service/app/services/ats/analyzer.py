"""How well a resume would come through an applicant tracking system for one job, by fixed rules.

The same file and job text always give the same score, and each point that is missing has a reason beside it.
No language model takes part. Skills are matched by the same engine as every other estimate in HireLens.
"""
import re
from datetime import date, datetime, timezone

from app.schemas.ats import AtsCheck, AtsFix, AtsKeyword, AtsPart, AtsReport
from app.schemas.job import ParsedJob
from app.schemas.matching import RequirementResult
from app.schemas.resume import ParsedResume
from app.services.extraction.document_extractor import ExtractedDocument
from app.services.matching.matching_engine import evaluate_requirements, experience_months, title_skills
from app.services.parsing.resume_parser import ResumeLine, parse_resume_text, resume_lines
from app.services.skills.taxonomy import get_taxonomy
from app.versions import ATS_VERSION

# Design choices, not fitted to any vendor's system.
KEYWORD_POINTS, PROOF_POINTS, STRUCTURE_POINTS, WRITING_POINTS = 50.0, 20.0, 20.0, 10.0
PREFERRED_WEIGHT = 0.4
TITLE_WEIGHT = 2.0
LISTED_CREDIT = 0.85
IMPLIED_CREDIT = 0.5  # A keyword filter looks for the word itself, so what is only implied counts half.
RELATED_CREDIT = 0.15
YEARS_SHARE = 0.4
MAX_FIXES = 12

ACTION_VERB = re.compile(
    r"^(?:\w+ly\s+)?(?:achieved|added|administered|advised|analy[sz]ed|architected|audited|authored|automated|boosted|built|coached|"
    r"collaborated|compiled|completed|conducted|configured|containeri[sz]ed|contributed|converted|coordinated|created|cut|debugged|"
    r"decreased|defined|delivered|deployed|designed|developed|directed|documented|drove|earned|engineered|enhanced|established|"
    r"evaluated|executed|expanded|fixed|generated|grew|handled|identified|implemented|improved|increased|influenced|integrated|"
    r"introduced|investigated|launched|led|maintained|managed|mentored|migrated|modelled|modeled|monitored|negotiated|optimi[sz]ed|"
    r"organi[sz]ed|oversaw|owned|performed|planned|prepared|presented|processed|produced|published|ran|rebuilt|reduced|refactored|"
    r"researched|resolved|reviewed|rewrote|saved|scaled|secured|shipped|simplified|sold|solved|streamed|streamlined|supervised|"
    r"supported|taught|tested|tracked|trained|translated|troubleshot|tuned|updated|validated|won|worked|wrote)\b",
    re.IGNORECASE,
)
# A year alone says when, not how much.
FIGURE = re.compile(r"(?<![\w.])(?!(?:19|20)\d{2}(?![\d%]))[$₹€£]?\d[\d,.]*\s*(?:%|\+|[kKmM]\b|x\b)?")
FIRST_PERSON = re.compile(r"\b(?:I|my|me)\b")


def _credit(r: RequirementResult) -> float:
    if r.status == "matched":
        return 1.0 if r.demonstrated else LISTED_CREDIT
    return {"implied": IMPLIED_CREDIT, "related": RELATED_CREDIT}.get(r.status, 0.0)


def _as_written(label: str, line: str | None) -> str:
    """Skills outside the taxonomy are stored in lower case; the job text has them as people write them."""
    names = []
    for name in label.split(" / "):
        found = re.search(rf"(?<!\w){re.escape(name)}(?!\w)", line or "", re.IGNORECASE)
        names.append(found.group(0) if found and name.islower() else name)
    return " / ".join(names)


def _keyword_note(r: RequirementResult) -> str | None:
    if r.status == "implied":
        return f"The word itself is not in your resume. {r.via} suggests it, but a keyword filter may not know that."
    if r.status == "related":
        return f"Not found. {r.via} is close, but not the same."
    if r.status == "matched" and not r.demonstrated:
        return "Listed, but no job or project shows it in use."
    return None


class _Structure:
    """Checks of the file and its layout. Each is worth points; a warning gets half of them."""

    def __init__(self) -> None:
        self.checks: list[AtsCheck] = []
        self.fixes: list[AtsFix] = []
        self.earned = 0.0
        self.possible = 0.0

    def add(self, points: float, label: str, status: str, detail: str, section: str = "layout", fix: str | None = None) -> None:
        share = {"pass": 1.0, "warn": 0.5, "fail": 0.0}[status]
        self.possible += points
        self.earned += points * share
        self.checks.append(AtsCheck(label=label, status=status, detail=detail, section=section))
        if fix:
            gain = points * (1 - share)
            self.fixes.append(AtsFix(section=section, priority="high" if gain >= 3 else "medium", title=fix, detail=detail, gain=gain))


def _structure(document: ExtractedDocument, resume: ParsedResume) -> _Structure:
    out = _Structure()
    found = set(resume.source_metadata.sections_found)
    words = len(document.text.split())

    email, phone = resume.personal.email, resume.personal.phone
    if email and phone:
        out.add(4, "Contact details", "pass", "An email address and a phone number can be read.")
    else:
        lacking = " and ".join(n for n, v in (("an email address", email), ("a phone number", phone)) if not v)
        out.add(4, "Contact details", "warn" if email or phone else "fail",
                f"No text with {lacking} could be read. Icons, pictures and page headers are often skipped.",
                fix=f"Write {lacking} as plain text at the top")

    if "experience" in found:
        out.add(4, "Experience section", "pass", "Found under a heading that systems know.", "experience")
    elif resume.projects:
        out.add(4, "Experience section", "warn", "Only projects were found. That is fine for a first job; an internship or volunteer work would add to it.", "experience",
                fix="Add internships, freelance or volunteer work under “Experience”")
    else:
        out.add(4, "Experience section", "fail", "No heading such as “Experience” or “Work Experience” was found, so your jobs may be filed wrongly.", "experience",
                fix="Put your jobs under the heading “Experience”")
    if "skills" in found:
        out.add(3, "Skills section", "pass", "Found under a heading that systems know.", "skills")
    else:
        out.add(3, "Skills section", "fail", "No heading such as “Skills” was found. It is the first place a keyword filter looks.", "skills",
                fix="Add a “Skills” section with the exact names of your tools")
    if "education" in found:
        out.add(2, "Education section", "pass", "Found under a heading that systems know.", "education")
    else:
        out.add(2, "Education section", "fail", "No heading such as “Education” was found.", "education", fix="Add an “Education” heading")

    if resume.experience:
        dated = sum(1 for e in resume.experience if e.start)
        if dated == len(resume.experience):
            out.add(3, "Dates of your jobs", "pass", "Every job has dates that can be read.", "experience")
        else:
            out.add(3, "Dates of your jobs", "warn" if dated else "fail",
                    f"Dates could be read for {dated} of {len(resume.experience)} entries. Systems count your years from them.", "experience",
                    fix="Write dates like “Mar 2023 - Present” beside every job")

    pages = document.page_count or 1
    if words < 180:
        out.add(4, "Length", "fail", f"Only {words} words could be read. Either the resume is very short or part of it is a picture.",
                fix="Add detail, and check that the text can be selected in the PDF")
    elif pages > 3 or words > 1400:
        out.add(4, "Length", "warn", f"{words} words on {pages} pages. Most people expect one or two pages.", fix="Shorten it to two pages")
    else:
        out.add(4, "Length", "pass", f"{words} words on {pages} page{'s' if pages > 1 else ''}.")
    return out


def _writing(lines: list[ResumeLine]) -> tuple[float, list[AtsCheck], list[AtsFix]]:
    work = [line for line in lines if line.section != "summary"]
    if not work:
        text = "No sentences about your work could be read under a job or a project."
        return 0.0, [AtsCheck(label="What you did", status="fail", detail=text, section="experience")], [
            AtsFix(section="experience", priority="high", title="Describe what you did in each job or project", detail=text, gain=WRITING_POINTS)
        ]
    checks, fixes, points = [], [], 0.0
    total = len(work)

    def rate(label: str, share: float, target: float, worth: float, detail: str, title: str) -> None:
        nonlocal points
        reached = min(1.0, share / target)
        points += worth * reached
        checks.append(AtsCheck(label=label, status="pass" if reached >= 1 else "warn" if reached >= 0.5 else "fail", detail=detail, section="experience"))
        if reached < 1:
            fixes.append(AtsFix(section="experience", priority="medium" if worth * (1 - reached) >= 2 else "low", title=title, detail=detail, gain=worth * (1 - reached)))

    figures = sum(bool(FIGURE.search(line.text)) for line in work)
    rate("Results with numbers", figures / total, 0.4, 5, f"{figures} of {total} lines about your work contain a figure.",
         "Add a real figure where you have one: users, time saved, size, money")
    verbs = sum(bool(ACTION_VERB.match(line.text)) for line in work)
    rate("Starts with what you did", verbs / total, 0.6, 3, f"{verbs} of {total} lines start with a verb such as “Built” or “Led”.",
         "Start each line with what you did")
    short = sum(len(line.text.split()) <= 35 and not FIRST_PERSON.search(line.text) for line in work)
    rate("Short and to the point", short / total, 0.9, 2, f"{short} of {total} lines are under 35 words and leave out “I” and “my”.",
         "Shorten long lines and leave out “I” and “my”")
    return points, checks, fixes


def _join(labels: list[str], limit: int = 6) -> str:
    more = len(labels) - limit
    return ", ".join(labels[:limit]) + (f" and {more} more" if more > 0 else "")


def analyze_ats(document: ExtractedDocument, job: ParsedJob, as_of: date | None = None) -> tuple[AtsReport, ParsedResume]:
    as_of = as_of or datetime.now(timezone.utc).date()
    resume = parse_resume_text(document)
    results = evaluate_requirements(job.requirements, resume, as_of)
    asked_in = {(r.kind, _as_written(r.label, r.evidence)): r.evidence for r in job.requirements}
    results = [r.model_copy(update={"label": _as_written(r.label, q.evidence)}) for r, q in zip(results, job.requirements)]
    in_title = title_skills(job)

    # ── Keywords ──
    weights = [(PREFERRED_WEIGHT if r.kind == "preferred" else 1.0) * (TITLE_WEIGHT if in_title & set(r.options) else 1.0) for r in results]
    total_weight = sum(weights) or 1.0
    keyword_points = KEYWORD_POINTS * sum(w * _credit(r) for w, r in zip(weights, results)) / total_weight
    worth = {id(r): KEYWORD_POINTS * w / total_weight for w, r in zip(weights, results)}
    core = [r for r in results if r.kind == "required"] or results

    # ── Proof ──
    shown = [r for r in core if r.demonstrated]
    share = sum((1.0 if r.status == "matched" else IMPLIED_CREDIT) for r in shown) / len(core) if core else 0.0
    minimum = job.experience_requirements.minimum_years
    years = experience_months(resume.experience, as_of) / 12
    proof_note = f"{len(shown)} of {len(core)} required skills are shown in a job or project."
    proof = share
    if minimum:
        # Years in work that shows none of the skills say nothing about this job.
        proof = (1 - YEARS_SHARE) * share + (YEARS_SHARE * min(1.0, years / minimum) if share else 0.0)
        proof_note += f" The job asks for {minimum}+ years; {years:.1f} were read from your dates, all jobs together."
    proof_points = PROOF_POINTS * proof

    # ── Structure and writing ──
    structure = _structure(document, resume)
    scale = STRUCTURE_POINTS / structure.possible
    structure_points = structure.earned * scale
    writing_points, writing_checks, writing_fixes = _writing(resume_lines(document.text))

    # ── What to change, by what it is worth ──
    fixes = [f.model_copy(update={"gain": f.gain * scale}) for f in structure.fixes] + writing_fixes
    proof_each = PROOF_POINTS * ((1 - YEARS_SHARE) if minimum else 1.0) / len(core) if core else 0.0

    def keyword_fix(items: list[RequirementResult], section: str, title: str, detail: str, gain_of) -> None:
        if items:
            gain = sum(gain_of(r) for r in items)
            fixes.append(AtsFix(section=section, priority="high" if gain >= 5 else "medium" if gain >= 2 else "low", title=title, detail=detail, gain=gain))

    missing = [r for r in results if r.kind == "required" and r.status in ("missing", "related")]
    keyword_fix(missing, "skills", f"Name these if you have used them: {_join([r.label for r in missing])}",
                "The job requires them and your resume does not mention them. Only add what is true; the rest is what to learn next.",
                lambda r: worth[id(r)] * (LISTED_CREDIT - _credit(r)))
    implied = [r for r in results if r.status == "implied"]
    keyword_fix(implied, "skills", f"Write out the words {_join([r.label for r in implied])}",
                "Your other skills suggest them, but a keyword filter looks for the word itself.",
                lambda r: worth[id(r)] * (LISTED_CREDIT - IMPLIED_CREDIT))
    listed = [r for r in core if r.status == "matched" and not r.demonstrated]
    keyword_fix(listed, "experience", f"Show where you used {_join([r.label for r in listed])}",
                "Listed as a skill, but no job or project says what you did with it.",
                lambda r: worth[id(r)] * (1 - LISTED_CREDIT) + proof_each)
    optional = [r for r in results if r.kind == "preferred" and r.status in ("missing", "related")]
    keyword_fix(optional, "skills", f"Nice to have: {_join([r.label for r in optional])}",
                "The job would like these. Add the ones you have used.", lambda r: worth[id(r)] * (LISTED_CREDIT - _credit(r)))
    if not resume.summary:
        fixes.append(AtsFix(section="summary", priority="low", title="Add a two-line summary aimed at this job", gain=0.0,
                            detail="It does not change the score, but a person reads it first. Name the role and your strongest matching skills."))

    enough = bool(results) and len(document.text.split()) >= 30
    score = round(keyword_points + proof_points + structure_points + writing_points) if enough else 0
    # A tidy file must not look like a good match when hardly any required skill is in it.
    met = [r for r in core if r.status in ("matched", "implied")]
    limit = 15 if not met else 40 if len(met) / len(core) < 0.25 else 100
    is_limited = bool(core) and score > limit
    score = min(score, limit) if core else score
    band = "strong" if score >= 75 else "fair" if score >= 55 else "weak"
    if not enough:
        summary = (
            "No skills or requirements could be read from this job description. Paste the part that lists what they ask for."
            if not results else "Too little text could be read from this resume to score it."
        )
    else:
        summary = f"{len(met)} of {len(core)} required keywords found, {len(shown)} of them shown in your work."
        if is_limited:
            summary += f" A tidy resume cannot make up for that, so the score stops at {limit}."
    fixes.sort(key=lambda f: -f.gain)
    return AtsReport(
        status="scored" if enough else "insufficient_data", score=score, band=band, summary=summary, job_title=job.title,
        parts=[
            AtsPart(key="keywords", label="Keywords from the job", points=round(keyword_points, 1), out_of=KEYWORD_POINTS,
                    note=f"{len(met)} of {len(core)} required keywords found."),
            AtsPart(key="proof", label="Proof in your work", points=round(proof_points, 1), out_of=PROOF_POINTS, note=proof_note),
            AtsPart(key="structure", label="Easy for software to read", points=round(structure_points, 1), out_of=STRUCTURE_POINTS,
                    note=f"{sum(c.status == 'pass' for c in structure.checks)} of {len(structure.checks)} checks passed."),
            AtsPart(key="writing", label="How your work is written", points=round(writing_points, 1), out_of=WRITING_POINTS,
                    note=f"{sum(c.status == 'pass' for c in writing_checks)} of {len(writing_checks)} checks passed."),
        ],
        keywords=[
            AtsKeyword(label=r.label, kind=r.kind, status=r.status, demonstrated=r.demonstrated, note=_keyword_note(r),
                       asked_in=asked_in.get((r.kind, r.label)), evidence=r.evidence[:2])
            for r in results
        ],
        checks=structure.checks + writing_checks,
        fixes=[f.model_copy(update={"gain": round(f.gain, 1)}) for f in fixes[:MAX_FIXES]],
        warnings=[*dict.fromkeys(document.warnings + job.warnings)],
        ats_version=ATS_VERSION, taxonomy_version=get_taxonomy().version,
    ), resume
