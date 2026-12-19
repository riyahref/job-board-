import base64
from fastapi import APIRouter, Depends, HTTPException, status
from app.config.settings import settings
from app.config.logging import get_logger
from app.schemas.resume import ResumeParseRequest, ResumeParseResponse
from app.security.authentication import verify_internal_secret
from app.services.extraction.document_extractor import (
    DocumentExtractionError,
    extract_document_text,
)
from app.services.parsing.resume_parser import parse_resume_text

router = APIRouter(prefix="/api/v1/resumes", dependencies=[Depends(verify_internal_secret)])
logger = get_logger("hirelens-ai.resume")


@router.post("/parse", response_model=ResumeParseResponse)
def parse_resume(payload: ResumeParseRequest):
    try:
        raw_bytes = base64.b64decode(payload.content_base64, validate=True)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid base64 document payload.",
        ) from exc

    try:
        extracted = extract_document_text(
            raw_bytes,
            filename=payload.filename,
            max_bytes=settings.ai_max_file_bytes,
        )
    except DocumentExtractionError as err:
        logger.warning(f"Resume extraction failed: {err.code}")
        raise HTTPException(
            status_code=422,
            detail={"code": err.code, "message": err.message},
        ) from err

    parsed = parse_resume_text(extracted)
    return ResumeParseResponse(parsed_resume=parsed, warnings=extracted.warnings)
