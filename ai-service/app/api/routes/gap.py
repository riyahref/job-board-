from fastapi import APIRouter, Depends, HTTPException, status

from app.schemas.gap import GapRequest, GapResponse, RolesResponse, RoleSummary
from app.security.authentication import verify_internal_secret
from app.services.gap.gap_analyzer import UnknownRoleError, analyze_gap
from app.services.skills.taxonomy import get_role_profiles

router = APIRouter(prefix="/api/v1/gap", dependencies=[Depends(verify_internal_secret)])


@router.get("/roles", response_model=RolesResponse)
def list_roles():
    profiles = get_role_profiles()
    return RolesResponse(
        version=profiles["version"],
        notice=profiles["notice"],
        roles=[RoleSummary(id=r["id"], title=r["title"]) for r in profiles["roles"]],
    )


@router.post("/analyze", response_model=GapResponse)
def analyze(payload: GapRequest):
    try:
        analysis = analyze_gap(payload.parsed_resume, payload.parsed_job, payload.role_id, payload.as_of)
    except UnknownRoleError as err:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "UNKNOWN_ROLE", "message": "Unknown target role."},
        ) from err
    return GapResponse(analysis=analysis)
