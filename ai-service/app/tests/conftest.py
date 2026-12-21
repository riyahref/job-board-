import os

# Tests never reach a real model, whatever ai-service/.env says. Environment variables win over that file.
# test_llm_live.py builds its own provider and runs only when asked to.
os.environ["LLM_PROVIDER"] = "deterministic"
os.environ["LLM_API_KEY"] = ""

from datetime import date

import pytest

from app.schemas.job import JobParseRequest
from app.services.extraction.document_extractor import ExtractedDocument
from app.services.parsing.job_parser import parse_job_description
from app.services.parsing.resume_parser import parse_resume_text

AS_OF = date(2026, 12, 1)

RESUME = """Asha Rao
asha@example.com | +91 98765 43210

WORK EXPERIENCE
Senior Backend Engineer, Orbit Pay
Mar 2021 - Present
- Built FastAPI services backed by PostgreSQL
- Streamed order events through Kafka, contact asha@example.com for a demo
Office Manager, Corner Bakery
Jan 2018 - Feb 2021
- Ran the staff rota

PROJECTS
Trail Finder
- React.js map front end

SKILLS
Python, ReactJS, Docker, Figma, Zylang

EDUCATION
B.Tech Computer Science, 2017
"""


def make_resume(text: str = RESUME):
    return parse_resume_text(ExtractedDocument(text=text, page_count=1, extraction_method="test", warnings=[]))


def make_job(**fields):
    base = {"title": "Engineer", "description": "Join the team.", "requirements": [], "skills": []}
    return parse_job_description(JobParseRequest(**(base | fields)))


@pytest.fixture
def resume():
    return make_resume()
