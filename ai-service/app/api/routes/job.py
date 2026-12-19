from fastapi import APIRouter, Depends
from app.schemas.job import JobParseRequest, JobParseResponse
from app.security.authentication import verify_internal_secret
from app.services.parsing.job_parser import parse_job_description

router = APIRouter(prefix="/api/v1/jobs", dependencies=[Depends(verify_internal_secret)])


@router.post("/parse", response_model=JobParseResponse)
def parse_job(payload: JobParseRequest):
    parsed = parse_job_description(payload)
    return JobParseResponse(parsed_job=parsed)
