import base64
import binascii

from fastapi import APIRouter, Depends, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from app.config.settings import settings
from app.providers.llm.factory import get_provider
from app.schemas.ats import AtsAdviceRequest, AtsAdviceResponse, AtsRequest, AtsResponse
from app.security.authentication import verify_internal_secret
from app.services.ats.analyzer import analyze_ats
from app.services.ats.job_text import read_job_text
from app.services.extraction.document_extractor import DocumentExtractionError, extract_document_text
from app.services.llm.ats_advice import advise_ats

router = APIRouter(prefix="/api/v1/ats", dependencies=[Depends(verify_internal_secret)])


def _analyze(payload: AtsRequest):
    try:
        data = base64.b64decode(payload.content_base64, validate=True)
    except (binascii.Error, ValueError) as err:
        raise HTTPException(status_code=400, detail={"code": "BAD_FILE", "message": "Invalid document payload."}) from err
    try:
        document = extract_document_text(data, filename=payload.filename, max_bytes=settings.ai_max_file_bytes)
    except DocumentExtractionError as err:
        raise HTTPException(status_code=422, detail={"code": err.code, "message": err.message}) from err
    job, job_text, warnings = read_job_text(payload.job_title, payload.job_description)
    report, resume = analyze_ats(document, job, payload.as_of)
    report.warnings = [*dict.fromkeys(report.warnings + warnings)]
    return job, job_text, report, resume, document.text


@router.post("/analyze", response_model=AtsResponse)
def analyze(payload: AtsRequest):
    """Rules only. Nothing leaves the service and nothing is kept."""
    return AtsResponse(report=_analyze(payload)[2])


@router.post("/advise", response_model=AtsAdviceResponse)
async def advise(payload: AtsAdviceRequest, request: Request):
    analyzed = await run_in_threadpool(_analyze, payload)
    advice = await advise_ats(
        *analyzed, get_provider(), payload.external_processing_consent, request.headers.get("X-Correlation-Id")
    )
    return AtsAdviceResponse(advice=advice)
