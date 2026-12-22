"""Regression floors on the synthetic datasets. Passing them is not a claim of real-world accuracy."""
import pytest

from evaluation.run_eval import run


@pytest.fixture(scope="module")
def result():
    return run()


def test_no_false_skills_or_merges(result):
    assert result["audit_prose"]["extraction"]["v2"]["fp"] == 0
    assert result["verb_phrases"]["extraction"]["v2"]["fp"] == 0
    for part in (result, result["heldout"], result["audit_heldout"]):
        assert part["extraction"]["v2"]["fp"] == 0
        assert part["normalization"]["false_merges"] == []


def test_quality_floors(result):
    assert result["extraction"]["v2"]["recall"] >= 0.75
    assert result["audit_prose"]["extraction"]["v2"]["recall"] >= 0.95
    assert result["verb_phrases"]["extraction"]["v2"]["recall"] >= 0.7
    assert result["matching"]["pairwise_ranking_accuracy"]["v2"] >= 0.95
    assert result["retrieval"]["concept_search"]["ndcg@5"] >= 0.9
    assert result["matching"]["repeat_runs_identical"]


def test_job_choice_and_everyday_searches(result):
    assert result["job_choice"]["accuracy"] >= 0.7
    for part in ("dev", "test"):
        search, before = result["job_search"][part]["search"], result["job_search"][part]["rules_then_words"]
        assert search["ndcg@5"] >= 0.7
        assert search["ndcg@5"] > before["ndcg@5"]
        silent, asked = search["shows_nothing_when_nothing_suits"].split("/")
        assert silent == asked


def test_bad_documents_fail_cleanly(result):
    assert not [v for v in result["failures"].values() if v == "ACCEPTED" or v.startswith("UNHANDLED")]


def test_recommendations_order_jobs_usefully(result):
    found = result["recommendations"]
    assert found["ndcg@5"] >= 0.9 > found["ndcg@5_unordered_list"]
    assert found["recall"] >= 0.8
