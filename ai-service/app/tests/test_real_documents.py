"""Defects found with real resumes and a wide set of jobs. The files here are synthetic."""
import json

import pytest

from app.schemas.job import JobParseRequest
from app.services.extraction.document_extractor import extract_document_text
from app.services.parsing.job_parser import parse_job_description
from app.services.parsing.resume_parser import parse_resume_text
from app.services.search.concept_search import understand_query
from evaluation.run_eval import DATA


def pdf(lines: list[tuple[int, int, str]]) -> bytes:
    """A one-page PDF whose text is stored in exactly this order."""
    stream = "\n".join(f"BT /F1 9 Tf 1 0 0 1 {x} {y} Tm ({text}) Tj ET" for x, y, text in lines).encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n%s\nendstream" % (len(stream), stream),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = b"%PDF-1.4\n", []
    for number, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n%s\nendobj\n" % (number, body)
    start = len(out)
    out += b"xref\n0 6\n0000000000 65535 f \n" + b"".join(b"%010d 00000 n \n" % o for o in offsets)
    return out + b"trailer << /Size 6 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF" % start


def lines_of(lines):
    return extract_document_text(pdf(lines), "resume.pdf", 100_000).text.splitlines()


def test_lines_stored_at_the_end_return_to_where_they_are_seen():
    stored = [(30, 750, "Skills"), (30, 700, "Projects"), (30, 685, "Shop API"), (30, 600, "Certifications"), (34, 585, "First aid"),
              (30, 735, "Languages: Python, Go"), (34, 670, "Built it with Redis")]
    assert lines_of(stored) == ["Skills", "Languages: Python, Go", "Projects", "Shop API", "Built it with Redis", "Certifications", "First aid"]
    resume = parse_resume_text(extract_document_text(pdf(stored), "resume.pdf", 100_000))
    assert "redis" in {t for p in resume.projects for t in p.technologies}


def test_columns_and_unusual_layouts_keep_their_stored_order():
    columns = [(30, 750, "Skills"), (30, 735, "Python"), (30, 600, "Go"), (320, 750, "Experience"), (320, 720, "Engineer"), (320, 700, "Acme")]
    assert lines_of(columns) == [text for _, _, text in columns]
    # The last line would land on top of an existing one.
    overlap = [(30, 750, "Skills"), (30, 735, "Python"), (30, 600, "Education"), (30, 736, "Hidden")]
    assert lines_of(overlap) == [text for _, _, text in overlap]


def requirements_of(*lines):
    job = parse_job_description(JobParseRequest(title="Engineer", description="", requirements=list(lines), skills=[]))
    return [(r.options, r.kind) for r in job.requirements]


def test_requirements_outside_the_taxonomy_are_not_dropped():
    assert requirements_of("Solidity", "Ethereum", "TypeScript", "Nice to have: Hardhat") == [
        (["custom:solidity"], "required"), (["custom:ethereum"], "required"), (["typescript"], "required"), (["custom:hardhat"], "preferred"),
    ]


@pytest.mark.parametrize("line", ["Shift work", "Fluent English", "A portfolio", "Bachelor's degree", "Willing to travel", "5+ years of experience"])
def test_lines_about_the_person_are_not_skills(line):
    assert requirements_of(line) == []


def test_names_with_a_slash_stay_whole():
    assert requirements_of("A/B testing and experimentation", "CI/CD") == [(["ab-testing"], "required"), (["ci-cd"], "required")]


def test_an_example_is_one_way_to_meet_the_requirement():
    assert requirements_of("A vector database such as Pinecone or Qdrant")[0][0] == ["vector-databases", "pinecone", "qdrant"]
    assert requirements_of("Docker, message queues such as RabbitMQ") == [(["docker"], "required"), (["message-queues", "rabbitmq"], "required")]


def test_icons_do_not_hide_a_skill():
    assert understand_query("\U0001f680 React").requirements[0].options == ["react"]


def test_synthetic_jobs_are_valid():
    data = json.loads((DATA / "synthetic_jobs.json").read_text(encoding="utf-8"))
    jobs = data["jobs"]
    assert data["notice"].startswith("SYNTHETIC")
    assert len(jobs) >= 30 and len({j["id"] for j in jobs}) == len(jobs) == len({j["description"] for j in jobs})
    assert len({j["role"] for j in jobs}) >= 13 and {j["seniority"] for j in jobs} >= {"intern", "junior", "mid", "senior"}
    for job in jobs:
        assert job["synthetic"] and job["required_skills"] and job["evaluation_notes"] and job["fit_for_cs_student"] in range(4)
