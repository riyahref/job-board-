from fastapi import APIRouter

from app.services.skills.taxonomy import get_role_profiles, get_taxonomy
from app.versions import PARSER_VERSION, SCORE_VERSION

router = APIRouter()


@router.get("/health")
async def health():
    return {"success": True, "status": "ok", "service": "hirelens-ai"}


@router.get("/ready")
async def ready():
    # Loading the taxonomy validates it, so a broken data file shows up here.
    return {
        "success": True,
        "status": "ready",
        "versions": {
            "parser": PARSER_VERSION,
            "score": SCORE_VERSION,
            "taxonomy": get_taxonomy().version,
            "roles": get_role_profiles()["version"],
        },
    }
