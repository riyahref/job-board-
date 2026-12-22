import pytest
from fastapi.testclient import TestClient

from app.config.settings import settings
from app.main import app
from app.services.search.concept_search import understand_query

client = TestClient(app)
HEADERS = {"X-Internal-Secret": settings.ai_internal_secret}


def post(path, body, headers=HEADERS):
    return client.post(path, json=body, headers=headers)


def test_brief_example_query():
    u = understand_query("Find candidates who have built backend APIs using Python and have experience with distributed systems.")
    assert {r.label for r in u.requirements} == {"API Development", "Python", "Distributed Systems"}
    assert {"fastapi", "kafka", "microservices"} <= set(u.expanded_skill_ids)
    assert u.text_terms == []


def test_query_filters_and_exclusions():
    u = understand_query("senior remote Python engineer with 5+ years, without PHP")
    assert (u.filters.minimum_years, u.filters.is_remote, u.filters.experience_level) == (5, True, "senior")
    assert u.excluded_skills == ["php"]


def test_rank_orders_excludes_and_explains():
    understanding = post("/api/v1/search/understand", {"query": "Python and Kafka, not PHP"}).json()["understanding"]
    body = {
        "requirements": understanding["requirements"],
        "excluded_skills": understanding["excluded_skills"],
        "documents": [
            {"ref": "listed", "skills": ["python", "kafka"]},
            {"ref": "shown", "skills": ["python", "kafka"], "demonstrated": ["python", "kafka"]},
            {"ref": "php", "skills": ["python", "kafka", "php"]},
            {"ref": "none", "skills": ["figma"]},
        ],
    }
    results = post("/api/v1/search/rank", body).json()["results"]
    assert [r["ref"] for r in results] == ["shown", "listed"]
    assert results[0]["requirements"][0]["status"] == "matched"


@pytest.mark.parametrize("path", ["/api/v1/search/understand", "/api/v1/search/rank", "/api/v1/gap/analyze", "/api/v1/matching/evaluate", "/api/v1/matching/explain"])
def test_internal_secret_is_required(path):
    assert post(path, {}, headers={}).status_code in (401, 403)


JOBS = [
    {"ref": "security", "skills": ["owasp"], "summary": "Application Security Engineer. OWASP, Penetration Testing. Find the hole before someone else does, then help close it."},
    {"ref": "designer", "skills": ["figma"], "summary": "Product Designer. Figma, Prototyping. Watch people use the screens, then redraw them."},
]


def test_a_search_without_skill_names_is_compared_by_meaning():
    body = {"query": "stopping hackers from breaking into apps", "documents": JOBS}
    results = post("/api/v1/search/rank", body).json()["results"]
    assert [(r["ref"], r["by_meaning"]) for r in results] == [("security", True)]
    assert post("/api/v1/search/rank", body | {"excluded_skills": ["owasp"]}).json()["results"] == []


def test_nothing_is_shown_when_nothing_suits():
    for query in ("dentist", "chef in a restaurant", "???", "zzxqj"):
        assert post("/api/v1/search/rank", {"query": query, "documents": JOBS}).json()["results"] == []


def test_resumes_are_never_compared_by_meaning():
    body = {"query": "stopping hackers", "documents": [{"ref": "resume", "skills": ["owasp"], "text": "Security Engineer"}]}
    assert post("/api/v1/search/rank", body).json()["results"] == []


def test_input_limits():
    assert post("/api/v1/search/understand", {"query": "x" * 501}).status_code == 422
    assert post("/api/v1/search/rank", {"documents": [{"ref": str(i)} for i in range(501)]}).status_code == 422
    assert post("/api/v1/gap/analyze", {"parsed_resume": {}}).status_code == 422


def test_roles_and_unknown_role():
    assert len(client.get("/api/v1/gap/roles", headers=HEADERS).json()["roles"]) == 9
    assert post("/api/v1/gap/analyze", {"parsed_resume": {}, "role_id": "nope"}).status_code == 404


def test_recommend_endpoint_is_internal_and_bounded():
    job = {"ref": "j", "parsed_job": {"title": "Engineer"}}
    assert post("/api/v1/matching/recommend", {"parsed_resume": {}, "jobs": [job]}, headers={}).status_code in (401, 403)
    assert post("/api/v1/matching/recommend", {"parsed_resume": {}, "jobs": [job] * 101}).status_code == 422
    body = post("/api/v1/matching/recommend", {"parsed_resume": {}, "jobs": [job]}).json()
    assert body["results"] == [] and body["taxonomy_version"]
