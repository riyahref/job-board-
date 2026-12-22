"""Evaluate the AI features on the synthetic datasets.

    python -m evaluation.run_eval [--json results.json]

Every number comes from synthetic data written by the same team as the taxonomy.
It can catch regressions and compare versions. It says nothing about real-world accuracy.
"""
import argparse
import json
import math
import re
import statistics
import time
from datetime import date
from pathlib import Path

from app.schemas.job import JobParseRequest
from app.schemas.matching import RecommendJob
from app.schemas.search import RankDocument, RankRequest
from app.services.extraction.document_extractor import DocumentExtractionError, ExtractedDocument, extract_document_text
from app.services.matching.matching_engine import evaluate_match, recommend_jobs
from app.services.parsing.job_parser import parse_job_description
from app.services.parsing.resume_parser import parse_resume_text
from app.services.search.concept_search import job_summary, rank_documents, understand_query
from app.services.skills.extractor import find_skill_mentions, normalize_skill
from app.services.skills.taxonomy import get_taxonomy
from app.versions import PARSER_VERSION, SCORE_VERSION, SEARCH_VERSION
from evaluation.baseline_v1 import v1_match_score, v1_skills

DATA = Path(__file__).parent / "datasets"
AS_OF = date(2026, 12, 1)  # Fixed, so current roles always have the same length.
K = 5


def load(name: str) -> dict:
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def resume_from(text: str):
    return parse_resume_text(ExtractedDocument(text=text, page_count=1, extraction_method="synthetic", warnings=[]))


def to_document(ref: str, resume) -> RankDocument:
    by = lambda sections: [s.id for s in resume.skill_profile if any(e.section in sections for e in s.evidence)]  # noqa: E731
    return RankDocument(
        ref=ref,
        skills=[s.id for s in resume.skill_profile],
        demonstrated=by({"experience", "project"}),
        project_skills=by({"project"}),
        text="; ".join(e.title for e in resume.experience if e.title)[:400],
        experience=[e.model_dump(include={"start", "end", "is_current"}) for e in resume.experience],
    )


def precision_recall(tp: int, fp: int, fn: int) -> dict:
    precision = tp / (tp + fp) if tp + fp else 1.0
    recall = tp / (tp + fn) if tp + fn else 1.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {"precision": round(precision, 3), "recall": round(recall, 3), "f1": round(f1, 3), "tp": tp, "fp": fp, "fn": fn}


def eval_extraction(data: dict) -> dict:
    counts = {"v2": [0, 0, 0], "v1": [0, 0, 0]}
    errors = []
    for case in data["extraction"]:
        expected = set(case["expected"])
        v2 = {
            m.skill_id for m in find_skill_mentions(case["text"], skill_list=case.get("skill_list", False)) if not m.negated
        }
        for name, found in (("v2", v2), ("v1", v1_skills(case["text"]))):
            counts[name][0] += len(found & expected)
            counts[name][1] += len(found - expected)
            counts[name][2] += len(expected - found)
        if v2 != expected:
            errors.append({"text": case["text"], "extra": sorted(v2 - expected), "missed": sorted(expected - v2)})
    return {name: precision_recall(*c) for name, c in counts.items()} | {"errors": errors}


def eval_normalization(data: dict) -> dict:
    wrong = [(label, want, got) for label, want in data["normalization"] if (got := normalize_skill(label)) != want]
    merged = [pair for pair in data["must_differ"] if normalize_skill(pair[0]) == normalize_skill(pair[1])]
    total = len(data["normalization"])
    return {
        "accuracy": round(1 - len(wrong) / total, 3),
        "cases": total,
        "wrong": wrong,
        "false_merges": merged,
        "distinct_pairs": len(data["must_differ"]),
    }


def _ndcg(ranked: list[str], gains: dict[str, int], k: int) -> float:
    dcg = sum((2 ** gains.get(ref, 0) - 1) / math.log2(i + 2) for i, ref in enumerate(ranked[:k]))
    ideal = sum((2**g - 1) / math.log2(i + 2) for i, g in enumerate(sorted(gains.values(), reverse=True)[:k]))
    return dcg / ideal if ideal else 1.0


def eval_retrieval(data: dict, resumes: dict) -> dict:
    documents = [to_document(ref, r) for ref, r in resumes.items()]
    # Keyword baseline: share of query words that appear in the resume text.
    texts = {ref: text.lower() for ref, text in data["candidates"].items()}

    def concept(query: str) -> list[str]:
        u = understand_query(query)
        request = RankRequest(
            requirements=u.requirements,
            excluded_skills=u.excluded_skills,
            text_terms=u.text_terms,
            project_focus=u.project_focus,
            minimum_years=u.filters.minimum_years,
            documents=documents,
        )
        return [r.ref for r in rank_documents(request)]

    def keyword(query: str) -> list[str]:
        words = [w for w in query.lower().replace(".", " ").split() if len(w) > 2 and w not in {"who", "with", "and", "the", "can", "have"}]
        scored = [(sum(w in text for w in words), ref) for ref, text in texts.items()]
        return [ref for score, ref in sorted(scored, key=lambda p: (-p[0], p[1])) if score]

    out = {}
    for name, search in (("concept_search", concept), ("keyword_baseline", keyword)):
        rows = []
        for q in data["queries"]:
            ranked, gains = search(q["query"]), q["relevant"]
            hits = sum(ref in gains for ref in ranked[:K])
            first = next((i + 1 for i, ref in enumerate(ranked) if ref in gains), None)
            rows.append(
                {
                    "query": q["query"],
                    "precision": hits / K,
                    "returned_precision": hits / max(1, min(K, len(ranked))),
                    "recall": hits / min(K, len(gains)),
                    "ndcg": _ndcg(ranked, gains, K),
                    "rr": 1 / first if first else 0.0,
                    "top": ranked[:K],
                }
            )
        out[name] = {
            f"precision@{K}": round(statistics.mean(r["precision"] for r in rows), 3),
            # Of the results shown. Higher than precision@k whenever fewer than k are returned.
            f"returned_precision@{K}": round(statistics.mean(r["returned_precision"] for r in rows), 3),
            f"recall@{K}": round(statistics.mean(r["recall"] for r in rows), 3),
            f"ndcg@{K}": round(statistics.mean(r["ndcg"] for r in rows), 3),
            "mrr": round(statistics.mean(r["rr"] for r in rows), 3),
            "queries": rows,
        }
    return out


def eval_matching(data: dict, resumes: dict) -> dict:
    right = {"v2": 0, "v1": 0}
    total, inversions = 0, []
    jobs = []
    for entry in data["jobs"]:
        job = parse_job_description(JobParseRequest(**entry["job"]))
        jobs.append(job)
        for better, worse in entry["better_than"]:
            total += 1
            a, b = (evaluate_match(resumes[r], job, AS_OF).overall_score for r in (better, worse))
            right["v2"] += a > b
            if a <= b:
                inversions.append({"job": job.title, "better": better, "worse": worse, "scores": [a, b]})
            a1, b1 = (v1_match_score(data["candidates"][r], entry["job"]) for r in (better, worse))
            right["v1"] += a1 > b1

    tp = fp = fn = 0
    for case in data["missing_skills"]:
        result = evaluate_match(resumes[case["candidate"]], jobs[case["job_index"]], AS_OF)
        found = {r.label for r in result.requirements if r.kind == "required" and r.status in ("missing", "related")}
        expected = set(case["missing"])
        tp, fp, fn = tp + len(found & expected), fp + len(found - expected), fn + len(expected - found)

    repeat = [evaluate_match(resumes["c01"], jobs[0], AS_OF).overall_score for _ in range(20)]
    return {
        "pairwise_ranking_accuracy": {k: round(v / total, 3) for k, v in right.items()},
        "pairs": total,
        "inversions": inversions,
        "missing_skill_detection": precision_recall(tp, fp, fn),
        "repeat_runs_identical": len(set(repeat)) == 1,
    }


def eval_recommendations(data: dict) -> dict:
    """Order of recommended jobs against labels. The baseline shows every job, as a plain job list does."""
    jobs = [RecommendJob(ref=ref, parsed_job=parse_job_description(JobParseRequest(description="", skills=[], **job))) for ref, job in data["jobs"].items()]
    ndcg, baseline, shown, good, found, relevant, first, mistakes = [], [], 0, 0, 0, 0, 0, []
    for number, case in enumerate(data["cases"]):
        gains = case["relevance"]
        ranked = [r.ref for r in recommend_jobs(resume_from(case["resume"]), jobs, 10, AS_OF)]
        shown += len(ranked)
        good += sum(ref in gains for ref in ranked)
        relevant += len(gains)
        found += sum(ref in ranked for ref in gains)
        mistakes += [{"case": number, "wrong": ref} for ref in ranked if ref not in gains]
        mistakes += [{"case": number, "missed": ref} for ref in gains if ref not in ranked]
        if gains:
            ndcg.append(_ndcg(ranked, gains, 5))
            baseline.append(_ndcg(list(data["jobs"]), gains, 5))
            first += bool(ranked) and gains.get(ranked[0]) == max(gains.values())
    return {
        "cases": len(data["cases"]),
        "ndcg@5": round(sum(ndcg) / len(ndcg), 3),
        "ndcg@5_unordered_list": round(sum(baseline) / len(baseline), 3),
        "best_job_first": f"{first}/{len(ndcg)}",
        "precision_of_shown": round(good / shown, 3),
        "recall": round(found / relevant, 3),
        "mistakes": mistakes,
    }


def eval_job_choice(data: dict) -> dict:
    """For one resume, is the better of two jobs scored higher?"""
    jobs = {ref: parse_job_description(JobParseRequest(description="", skills=[], **job)) for ref, job in data["jobs"].items()}
    wrong = []
    for number, case in enumerate(data["cases"]):
        resume = resume_from(case["resume"])
        better, worse = (evaluate_match(resume, jobs[case[k]], AS_OF).overall_score for k in ("better", "worse"))
        if better <= worse:
            wrong.append({"case": number, "better": [case["better"], better], "worse": [case["worse"], worse]})
    total = len(data["cases"])
    return {"accuracy": round(1 - len(wrong) / total, 3), "cases": total, "wrong": wrong}


def eval_job_search(data: dict) -> dict:
    """Everyday searches over jobs. `rules_then_words` is the search as it was before meanings were compared."""
    documents, words = [], {}
    for ref, job in data["jobs"].items():
        parsed = parse_job_description(JobParseRequest(**job))
        skills = [o for r in parsed.requirements for o in r.options]
        documents.append(RankDocument(ref=ref, skills=skills, demonstrated=[o for r in parsed.requirements if r.kind == "required" for o in r.options], text=job["title"], summary=job_summary(job["title"], parsed.requirements, job["description"])))
        words[ref] = set(re.findall(r"[a-z+#]{3,}", " ".join([job["title"], job["description"], *job["skills"]]).lower()))

    def search(query: str, by_meaning: bool) -> list[str]:
        u = understand_query(query)
        request = RankRequest(query=query if by_meaning else None, requirements=u.requirements, excluded_skills=u.excluded_skills, text_terms=u.text_terms, documents=documents)
        found = [r.ref for r in rank_documents(request)] if by_meaning or u.requirements else []
        if found or by_meaning:
            return found
        shared = {ref: len(set(query.lower().split()) & w) for ref, w in words.items()}
        return [ref for ref, n in sorted(shared.items(), key=lambda p: (-p[1], p[0])) if n]

    out = {}
    for part in ("dev", "test"):
        for name, by_meaning in (("search", True), ("rules_then_words", False)):
            ndcg, precision, silent = [], [], []
            for q in data[part]:
                found, gains = search(q["query"], by_meaning), q["relevant"]
                if gains:
                    ndcg.append(_ndcg(found, gains, K))
                    precision.append(sum(ref in gains for ref in found) / len(found) if found else 0.0)
                else:
                    silent.append(not found)
            out.setdefault(part, {})[name] = {
                f"ndcg@{K}": round(statistics.mean(ndcg), 3),
                "precision_of_shown": round(statistics.mean(precision), 3),
                "shows_nothing_when_nothing_suits": f"{sum(silent)}/{len(silent)}",
            }
    return out


def eval_latency(data: dict, resumes: dict) -> dict:
    def measure(fn, runs: int = 60) -> dict:
        fn()
        samples = []
        for _ in range(runs):
            start = time.perf_counter()
            fn()
            samples.append((time.perf_counter() - start) * 1000)
        samples.sort()
        return {"p50_ms": round(samples[len(samples) // 2], 2), "p95_ms": round(samples[int(len(samples) * 0.95)], 2)}

    job = parse_job_description(JobParseRequest(**data["jobs"][0]["job"]))
    documents = [to_document(f"{ref}-{i}", r) for i in range(32) for ref, r in resumes.items()][:500]
    u = understand_query(data["queries"][0]["query"])
    request = RankRequest(requirements=u.requirements, documents=documents)
    return {
        "parse_resume": measure(lambda: resume_from(data["candidates"]["c01"])),
        "evaluate_match": measure(lambda: evaluate_match(resumes["c01"], job, AS_OF)),
        "understand_query": measure(lambda: understand_query(data["queries"][0]["query"])),
        "rank_500_documents": measure(lambda: rank_documents(request), runs=20),
    }


def eval_failures() -> dict:
    """Bad documents must fail with a known code, never an unhandled exception."""
    cases = {
        "empty": (b"", "a.pdf"),
        "wrong_signature": (b"not a document", "a.pdf"),
        "truncated_pdf": (b"%PDF-1.4\n1 0 obj", "a.pdf"),
        "broken_docx": (b"PK\x03\x04broken", "a.docx"),
        "oversized": (b"%PDF-" + b"0" * 2048, "a.pdf"),
    }
    outcome = {}
    for name, (payload, filename) in cases.items():
        try:
            extract_document_text(payload, filename, 1024)
            outcome[name] = "ACCEPTED"
        except DocumentExtractionError as err:
            outcome[name] = err.code
        except Exception as err:  # noqa: BLE001 - the point is to report these
            outcome[name] = f"UNHANDLED {type(err).__name__}"
    return outcome


def run() -> dict:
    skills, retrieval, heldout = load("skills.json"), load("retrieval.json"), load("heldout.json")
    prose, audit = load("audit_prose.json"), load("audit_heldout.json")
    resumes = {ref: resume_from(text) for ref, text in retrieval["candidates"].items()}
    return {
        "data": "synthetic",
        "versions": {
            "parser": PARSER_VERSION,
            "score": SCORE_VERSION,
            "search": SEARCH_VERSION,
            "taxonomy": get_taxonomy().version,
        },
        "normalization": eval_normalization(skills),
        "extraction": eval_extraction(skills),
        "matching": eval_matching(retrieval, resumes),
        "retrieval": eval_retrieval(retrieval, resumes),
        "heldout": {
            "normalization": eval_normalization(heldout),
            "extraction": eval_extraction(heldout),
            "retrieval": eval_retrieval(retrieval | {"queries": heldout["queries"]}, resumes),
        },
        "verb_phrases": {"extraction": eval_extraction(load("verb_phrases.json"))},
        "audit_prose": {"extraction": eval_extraction(prose)},
        "audit_heldout": {"normalization": eval_normalization(audit), "extraction": eval_extraction(audit)},
        "recommendations": eval_recommendations(load("recommendations.json")),
        "job_choice": eval_job_choice(load("job_choice.json")),
        "job_search": eval_job_search(load("job_search.json")),
        "failures": eval_failures(),
        "latency": eval_latency(retrieval, resumes),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", type=Path, help="also write the full result here")
    args = parser.parse_args()
    result = run()
    if args.json:
        args.json.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print("SYNTHETIC DATA - not a measure of real-world accuracy\n")
    print(json.dumps(result, indent=1))


if __name__ == "__main__":
    main()
