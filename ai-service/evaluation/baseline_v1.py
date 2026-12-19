"""Phase 3 (v1) skill extraction and scoring, frozen for comparison only. Never import from `app`."""
import re

LANGUAGES = {"python", "javascript", "typescript", "java", "go", "rust", "c++", "c#", "sql", "ruby", "php"}
TOOLS = {
    "docker", "kubernetes", "redis", "mongodb", "postgresql", "mysql", "git", "aws", "gcp", "azure", "linux", "bullmq",
}
FRAMEWORKS = {"react", "node.js", "express", "fastapi", "django", "flask", "next.js", "spring", "angular", "vue"}
TECHNICAL = {
    "rest api", "graphql", "microservices", "ci/cd", "unit testing", "system design", "machine learning", "nlp",
}
CANONICAL = {
    "c++": "cpp", "c#": "csharp", "node.js": "nodejs", "next.js": "nextjs", "rest api": "rest-api", "ci/cd": "ci-cd",
    "unit testing": "unit-testing", "system design": "system-design", "machine learning": "machine-learning",
}


def _raw(text: str) -> set[str]:
    lower = text.lower()
    bounded = {s for s in LANGUAGES | TOOLS if re.search(rf"\b{re.escape(s)}\b", lower)}
    return bounded | {s for s in FRAMEWORKS | TECHNICAL if s in lower}


def v1_skills(text: str) -> set[str]:
    return {CANONICAL.get(s, s) for s in _raw(text)}


def v1_match_score(resume_text: str, job: dict) -> float:
    have = _raw(resume_text)
    extracted = _raw("\n".join([job["title"], job["description"], *job["requirements"]]))
    required = {s.strip().lower() for s in job["skills"]} or extracted
    preferred = extracted - required
    share = lambda want: len(want & have) / len(want) * 100 if want else 100.0  # noqa: E731
    lines = [line.strip().lower() for line in resume_text.splitlines() if line.strip()]
    roles = sum(any(k in line for k in ("engineer", "developer", "intern", "architect", "manager")) for line in lines)
    projects = sum(line.startswith("project") for line in lines)
    return (
        0.50 * share(required)
        + 0.15 * share(preferred)
        + 0.20 * min(100, min(roles, 5) * 40)
        + 0.15 * min(100, min(projects, 5) * 50)
    )
