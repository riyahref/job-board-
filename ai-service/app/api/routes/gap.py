from fastapi import APIRouter, Depends, HTTPException, Request, status
from starlette.concurrency import run_in_threadpool

from app.providers.llm.factory import get_provider

from app.schemas.gap import GapRequest, GapResponse, RolesResponse, RoleSummary
from app.security.authentication import verify_internal_secret
from app.services.gap.gap_analyzer import UnknownRoleError, analyze_gap
from app.services.llm.gap_advice import advise
from app.services.llm.privacy import candidate_data_permitted
from app.services.skills.taxonomy import get_role_profiles

router = APIRouter(prefix="/api/v1/gap", dependencies=[Depends(verify_internal_secret)])


@router.get("/roles", response_model=RolesResponse)
def list_roles():
    profiles = get_role_profiles()
    return RolesResponse(
        llm_available=get_provider().live and candidate_data_permitted(True)[0],
        version=profiles["version"],
        notice=profiles["notice"],
        roles=[RoleSummary(id=r["id"], title=r["title"]) for r in profiles["roles"]],
    )


@router.post("/analyze", response_model=GapResponse)
async def analyze(payload: GapRequest, request: Request):
    try:
        analysis = await run_in_threadpool(
            analyze_gap, payload.parsed_resume, payload.parsed_job, payload.role_id, payload.as_of
        )
    except UnknownRoleError as err:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "UNKNOWN_ROLE", "message": "Unknown target role."},
        ) from err
    advice = await advise(
        analysis, get_provider(), payload.external_processing_consent, request.headers.get("X-Correlation-Id")
    )
    if advice is not None:
        analysis = analysis.model_copy(update={"llm_advice": advice})
    return GapResponse(analysis=analysis)
