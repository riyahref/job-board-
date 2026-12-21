import pytest

from app.services.gap.gap_analyzer import UnknownRoleError, analyze_gap
from app.services.matching.matching_engine import evaluate_match, experience_months, recommend_jobs
from app.schemas.job import JobParseRequest
from app.schemas.matching import RecommendJob
from app.services.parsing.job_parser import parse_job_description
from app.tests.conftest import AS_OF, RESUME, make_job, make_resume

JOB = {"title": "Backend Engineer", "requirements": ["3+ years", "Python", "PostgreSQL", "RabbitMQ", "Docker is a plus"], "skills": []}


def score(resume, **job):
    return evaluate_match(resume, make_job(**(JOB | job)), AS_OF)


def by_label(result):
    return {r.label: r for r in result.requirements}


def test_reproducible(resume):
    a, b = score(resume), score(resume)
    assert a.model_dump(exclude={"generated_at"}) == b.model_dump(exclude={"generated_at"})


def test_weights_sum_to_one(resume):
    for job in ({}, {"requirements": ["Python"]}):
        d = score(resume, **job).dimensions
        total = sum(getattr(d, k).weight for k in type(d).model_fields)
        assert total == pytest.approx(1, abs=0.001)


def test_statuses(resume):
    found = by_label(score(resume))
    assert found["PostgreSQL"].status == "matched" and found["PostgreSQL"].demonstrated
    assert found["RabbitMQ"].status == "related"  # Kafka is not RabbitMQ.
    assert "rabbitmq" in score(resume).skill_gaps


def test_every_match_has_evidence(resume):
    for r in score(resume).requirements:
        assert (r.status == "missing") == (not r.evidence)


@pytest.mark.parametrize("extra", ["\nRabbitMQ, Terraform", "\nPROJECTS\nQueue\n- RabbitMQ consumer in Python", "\nCERTIFICATIONS\nDocker Associate"])
def test_adding_evidence_never_lowers_the_score(resume, extra):
    assert score(make_resume(RESUME + extra)).overall_score >= score(resume).overall_score


@pytest.mark.parametrize(
    "old,new",
    [("Asha Rao", "John Smith"), ("B.Tech Computer Science, 2017", "B.Tech Computer Science, 1987"), ("asha@example.com", "x@other.org"),
     ("EDUCATION\n", "EDUCATION\nSt Mary Women's College\n"), ("SKILLS\n", "HOBBIES\nChurch choir, cricket\n\nSKILLS\n")],
)
def test_personal_details_do_not_change_the_score(resume, old, new):
    assert score(make_resume(RESUME.replace(old, new))).overall_score == score(resume).overall_score


def test_career_break_costs_nothing():
    text = "EXPERIENCE\nEngineer, A\n{}\n- Python and PostgreSQL services\n\nSKILLS\nGit, Linux, SQL"
    recent = make_resume(text.format("Jan 2020 - Dec 2025"))
    long_ago = make_resume(text.format("Jan 2010 - Dec 2015"))
    assert score(recent).overall_score == score(long_ago).overall_score


def test_overlapping_roles_count_once():
    r = make_resume("EXPERIENCE\nEngineer, A\nJan 2020 - Dec 2021\n- x\nConsultant, B\nJan 2021 - Dec 2021\n- y")
    assert experience_months(r.experience, AS_OF) == 24


def test_entry_level_counts_projects():
    student = make_resume("PROJECTS\nShop\n- Python API on PostgreSQL\n\nSKILLS\nPython, PostgreSQL, Git")
    req = {"requirements": ["Python", "PostgreSQL"]}
    assert score(student, experience_level="entry", **req).overall_score > score(student, experience_level="mid", **req).overall_score


def test_no_data_is_not_scored(resume):
    assert score(resume, title="Helper", requirements=[]).status == "insufficient_data"
    empty = score(make_resume("Hello there"))
    assert empty.status == "insufficient_data" and empty.confidence.level == "low"


def test_keyword_stuffing_scores_below_demonstrated_work():
    stuffed = make_resume("SKILLS\nPython, PostgreSQL, RabbitMQ, Docker, Kafka, Redis, Go, Java")
    worked = make_resume("EXPERIENCE\nEngineer, A\nJan 2020 - Dec 2024\n- Python services on PostgreSQL with RabbitMQ in Docker")
    assert score(worked).overall_score > score(stuffed).overall_score


def test_notice_denies_hiring_probability(resume):
    assert "not a probability of being hired" in score(resume).decision_support_notice


def test_gap_links_each_recommendation_to_a_gap(resume):
    result = analyze_gap(resume, make_job(**JOB), None, AS_OF)
    assert {g.skill for g in result.gaps if g.kind == "required"} >= {"RabbitMQ"}
    assert all(g.recommendation.addresses == g.skill for g in result.gaps)
    rabbit = next(g for g in result.gaps if g.skill == "RabbitMQ")
    assert rabbit.type == "related_only" and rabbit.builds_on == ["Kafka"]
    assert not {g.skill for g in result.gaps} & {e.skill for e in result.evidence if e.demonstrated}


def test_gap_against_role(resume):
    result = analyze_gap(resume, None, "backend-developer", AS_OF)
    assert "not statistics" in result.target.notice
    with pytest.raises(UnknownRoleError):
        analyze_gap(resume, None, "astronaut", AS_OF)


def test_framework_at_work_demonstrates_its_listed_language(resume):
    python = by_label(score(resume))["Python"]
    assert python.status == "matched" and python.demonstrated and python.note is None
    assert {e.section for e in python.evidence} >= {"skills", "experience"}


def test_years_in_unrelated_work_are_not_relevant_experience():
    bakery = make_resume("Kim Doe\nEXPERIENCE\nOffice Manager, Bakery\nJan 2010 - Present\n- Ordered flour and kept the rota\nSKILLS\nExcel")
    job = parse_job_description(JobParseRequest(
        title="Data role", description="A small team building useful things together every day.",
        requirements=["3+ years of experience", "Python", "PostgreSQL"], job_type="full-time", experience_level="mid"))
    result = evaluate_match(bakery, job, AS_OF)
    assert result.overall_score == 0
    assert "not counted" in result.dimensions.experience_relevance.note


def test_a_required_skill_outside_the_taxonomy_is_found_in_prose_but_not_when_negated():
    job = parse_job_description(JobParseRequest(
        title="Operations role", description="A small team building useful things together every day.",
        requirements=["Clear writing"], skills=["Salesforce"], job_type="full-time", experience_level="mid"))
    text = "Kim Doe\nEXPERIENCE\nOperations Lead, Acme\nJan 2021 - Present\n- {}\nSKILLS\nExcel, Jira"
    used = evaluate_match(make_resume(text.format("Configured Salesforce workflows for renewals")), job, AS_OF)
    row = next(r for r in used.requirements if r.label.lower() == "salesforce")
    assert row.status == "matched" and row.demonstrated and "Salesforce" in row.evidence[0].text
    unused = evaluate_match(make_resume(text.format("No experience with Salesforce yet")), job, AS_OF)
    assert next(r for r in unused.requirements if r.label.lower() == "salesforce").status == "missing"


def test_a_newer_role_lowers_an_old_skill_only_through_the_recency_rule():
    old = "Kim\nEXPERIENCE\nDeveloper, A\nJan 2010 - Dec 2014\n- Wrote Python services\n"
    job = parse_job_description(JobParseRequest(
        title="Developer", description="A small team building useful things together every day.",
        requirements=["Python"], job_type="full-time", experience_level="mid"))
    before = evaluate_match(make_resume(old), job, AS_OF).overall_score
    after = evaluate_match(make_resume(old + "Developer, B\nJan 2021 - Present\n- Wrote Java services"), job, AS_OF).overall_score
    assert (before, after) == (100, 90)


def test_recommendations_use_the_same_score_and_skip_unrelated_jobs(resume):
    jobs = {
        "backend": make_job(**JOB),
        "partial": make_job(title="Data Engineer", requirements=["Python", "Snowflake", "Airflow"]),
        "unrelated": make_job(title="Nurse", requirements=["Patient care", "Nursing licence"]),
        "empty": make_job(title="Helper"),
    }
    found = recommend_jobs(resume, [RecommendJob(ref=k, parsed_job=j) for k, j in jobs.items()], 10, AS_OF)
    assert [r.ref for r in found] == ["backend", "partial"]
    for r in found:
        assert r.overall_score == evaluate_match(resume, jobs[r.ref], AS_OF).overall_score
    assert "Python" in found[0].matched and "RabbitMQ" in found[0].missing
    assert len(recommend_jobs(resume, [RecommendJob(ref=k, parsed_job=j) for k, j in jobs.items()], 1, AS_OF)) == 1
