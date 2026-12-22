from fastapi import APIRouter, Depends, Request

from app.providers.llm.factory import get_provider
from app.schemas.matching import (
    ExplainRequest,
    ExplainResponse,
    MatchEvaluationRequest,
    MatchEvaluationResponse,
    RecommendRequest,
    RecommendResponse,
)
from app.security.authentication import verify_internal_secret
from app.services.llm.fit_explanation import explain_fit
from app.services.matching.matching_engine import evaluate_match, recommend_jobs
from app.services.skills.taxonomy import get_taxonomy
from app.versions import SCORE_VERSION

router = APIRouter(prefix="/api/v1/matching", dependencies=[Depends(verify_internal_secret)])


@router.post("/evaluate", response_model=MatchEvaluationResponse)
def evaluate(payload: MatchEvaluationRequest):
    return MatchEvaluationResponse(match=evaluate_match(payload.parsed_resume, payload.parsed_job, payload.as_of))


@router.post("/explain", response_model=ExplainResponse)
async def explain(payload: ExplainRequest, request: Request):
    return ExplainResponse(
        explanation=await explain_fit(
            payload.job_title,
            payload.requirements,
            get_provider(),
            payload.external_processing_consent,
            request.headers.get("X-Correlation-Id"),
        )
    )


@router.post("/recommend", response_model=RecommendResponse)
def recommend(payload: RecommendRequest):
    return RecommendResponse(
        results=recommend_jobs(payload.parsed_resume, payload.jobs, payload.limit, payload.as_of),
        score_version=SCORE_VERSION,
        taxonomy_version=get_taxonomy().version,
    )
