import pytest

from app.services.skills.extractor import find_skill_mentions, normalize_skill, redact_contact_details
from app.services.skills.taxonomy import Taxonomy, TaxonomyError, get_role_profiles, get_taxonomy


def ids(text, **kw):
    return {m.skill_id for m in find_skill_mentions(text, **kw) if not m.negated}


@pytest.mark.parametrize("label", ["React.js", "ReactJS", "React", "React frontend", "react 18"])
def test_react_spellings_share_one_id(label):
    assert normalize_skill(label) == "react"


@pytest.mark.parametrize(
    "a,b",
    [("Java", "JavaScript"), ("C", "C++"), ("C++", "C#"), ("React", "React Native"), ("SQL", "MySQL"),
     ("Angular", "AngularJS"), ("Spring", "Spring Boot"), ("C++ programming", "C")],
)
def test_distinct_skills_stay_distinct(a, b):
    assert normalize_skill(a) != normalize_skill(b)


def test_unknown_skill_is_kept_as_custom():
    assert normalize_skill("Solidity") == "custom:solidity"
    assert normalize_skill("  ") is None


@pytest.mark.parametrize(
    "text",
    ["I love spring break and go hiking", "Express your ideas", "the rest of the team", "Excel at sales",
     "R&D budget", "https://github.com/me/react", "Cut costs in Spring 2023"],
)
def test_ordinary_words_are_not_skills(text):
    assert ids(text) == set()


@pytest.mark.parametrize(
    "text,expected",
    [("Wrote services in Go and C++", {"go", "cpp"}), ("a React dashboard", {"react"}), ("React developers", {"react"}),
     ("React Native app", {"react-native"}), ("ASP.NET and C#", {"dotnet", "csharp"})],
)
def test_technologies_in_prose(text, expected):
    assert ids(text) == expected


@pytest.mark.parametrize("text", ["No experience with Docker", "Docker is not required", "I have never used Docker"])
def test_negated_skills_do_not_count(text):
    assert ids(text) == set()


def test_negation_stops_at_contrast():
    assert ids("No experience with Docker but strong in Python") == {"python"}


def test_mention_keeps_original_spelling():
    assert find_skill_mentions("Built with ReactJS")[0].text == "ReactJS"


def test_contact_details_are_redacted():
    out = redact_contact_details("mail a.b@example.com or +91 98765 43210, https://x.dev/me")
    assert "example.com" not in out and "98765" not in out and "x.dev" not in out


def test_long_hostile_line_is_bounded():
    assert find_skill_mentions("no " * 200_000 + "Docker") == []


def test_implications_are_transitive():
    assert {"react", "javascript"} <= get_taxonomy().get("nextjs").implies


def _raw(**skill):
    return {"version": "t", "categories": {"c": {"technical": True, "legacy_bucket": None}},
            "skills": [{"id": "a", "name": "A", "category": "c"}, {"id": "b", "name": "B", "category": "c"} | skill]}


@pytest.mark.parametrize("bad", [{"aliases": ["a"]}, {"implies": ["zzz"]}, {"implies": ["b"]}, {"ambiguous": ["x"]}, {"id": "a"}])
def test_broken_taxonomy_is_rejected(bad):
    with pytest.raises(TaxonomyError):
        Taxonomy(_raw(**bad))


def test_role_profiles_only_reference_known_skills():
    assert len(get_role_profiles()["roles"]) == 9


@pytest.mark.parametrize("product, concept", [
    ("snowflake", "data-warehousing"), ("grafana", "monitoring"), ("jest", "unit-testing"), ("qdrant", "vector-databases"),
    ("github", "git"), ("scrum", "agile"), ("jwt", "authentication"), ("matplotlib", "data-visualization"),
])
def test_a_product_shows_its_concept_without_being_the_same_skill(product, concept):
    skill = get_taxonomy().get(product)
    assert concept in skill.implies
    assert product not in get_taxonomy().get(concept).implies
