"""Evaluate the ATS check on synthetic resumes and jobs.

    python -m evaluation.ats_eval            rules only, offline
    python -m evaluation.ats_eval --live     also asks the configured language model (invented people only)

The live part measures what the checks in ats_advice keep and remove. Written by the same person as the rules, and small:
it catches regressions and says nothing about real-world accuracy.
"""
import argparse
import asyncio
import json
import sys
import time
from datetime import date
from itertools import combinations
from pathlib import Path

from app.services.ats.analyzer import analyze_ats
from app.services.ats.job_text import read_job_text
from app.services.extraction.document_extractor import ExtractedDocument

DATA = json.loads((Path(__file__).parent / "datasets" / "ats.json").read_text(encoding="utf-8"))
AS_OF = date(2026, 12, 1)


def analyze(job: str, resume: str):
    text = DATA["resumes"][resume]
    parsed, job_text, _ = read_job_text("", DATA["jobs"][job]["text"] if job in DATA["jobs"] else DATA["live_jobs"][job])
    report, parsed_resume = analyze_ats(ExtractedDocument(text, 1, "synthetic", []), parsed, AS_OF)
    return parsed, job_text, report, parsed_resume, text


def rates(expected: set, found: set, total: dict) -> None:
    total["tp"] += len(expected & found)
    total["fp"] += len(found - expected)
    total["fn"] += len(expected - found)


def summary(total: dict) -> dict:
    tp, fp, fn = total["tp"], total["fp"], total["fn"]
    return {**total, "precision": round(tp / (tp + fp), 3) if tp + fp else 1.0, "recall": round(tp / (tp + fn), 3) if tp + fn else 1.0}


def run() -> dict:
    asks, lacks = {"tp": 0, "fp": 0, "fn": 0}, {"tp": 0, "fp": 0, "fn": 0}
    right, pairs, misses, scores = 0, 0, [], {}
    for name, job in DATA["jobs"].items():
        reports = {r: analyze(name, r)[2] for r in {*job["order"], *job["lacks"]}}
        scores[name] = {r: reports[r].score for r in job["order"]}
        required = [k for k in next(iter(reports.values())).keywords if k.kind == "required"]
        expected, found = {a.lower() for a in job["asks"]}, {k.label.lower() for k in required}
        rates(expected, found, asks)
        misses += [f"{name}: asks {x}" for x in sorted(expected ^ found)]
        for resume, missing in job["lacks"].items():
            expected = {m.lower() for m in missing}
            found = {k.label.lower() for k in reports[resume].keywords if k.kind == "required" and k.status in ("missing", "related")}
            rates(expected, found, lacks)
            misses += [f"{name}/{resume}: lacks {x}" for x in sorted(expected ^ found)]
        for better, worse in combinations(job["order"], 2):
            pairs += 1
            right += reports[better].score > reports[worse].score
    return {"required_skills": summary(asks), "missing_keywords": summary(lacks),
            "better_resume_scores_higher": f"{right}/{pairs}", "scores": scores, "differences": misses}


async def run_live(pause: float) -> dict:
    from app.providers.llm.factory import get_provider
    from app.services.llm.ats_advice import advise_ats

    result, kept, dropped = {}, 0, 0
    for i, (job, resume) in enumerate(DATA["live"]):
        if i:
            await asyncio.sleep(pause)  # The free plan counts tokens per minute.
        started = time.perf_counter()
        advice = await advise_ats(*analyze(job, resume), get_provider(), True)
        kept += len(advice.sections) + len(advice.rewrites) + len(advice.extra_requirements)
        dropped += advice.dropped_count
        result[f"{job}/{resume}"] = {"seconds": round(time.perf_counter() - started, 1), **advice.model_dump(exclude={"provider"})}
    return {"kept": kept, "removed_by_checks": dropped, "answers": result}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--pause", type=float, default=12)
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    print("SYNTHETIC DATA - not a measure of real-world accuracy\n")
    print(json.dumps(run(), indent=1))
    if args.live:
        print(json.dumps(asyncio.run(run_live(args.pause)), indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
