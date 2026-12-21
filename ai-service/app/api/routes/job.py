from fastapi import APIRouter, Depends, Request
from starlette.concurrency import run_in_threadpool

from app.providers.llm.factory import get_provider
from app.schemas.job import JobParseRequest, JobParseResponse
from app.security.authentication import verify_internal_secret
from app.services.llm.job_review import review_job
from app.services.parsing.job_parser import parse_job_description

router = APIRouter(prefix="/api/v1/jobs", dependencies=[Depends(verify_internal_secret)])


@router.post("/parse", response_model=JobParseResponse)
async def parse_job(payload: JobParseRequest, request: Request):
    parsed = await run_in_threadpool(parse_job_description, payload)
    # The rule-based result is complete on its own; a model's reading is added beside it, with its status.
    review = await review_job(payload, parsed, get_provider(), request.headers.get("X-Correlation-Id"))
    if review is not None:
        parsed = parsed.model_copy(update={"llm_review": review})
    return JobParseResponse(parsed_job=parsed)
