from fastapi import APIRouter, Depends

from app.schemas.search import QueryRequest, QueryResponse, RankRequest, RankResponse
from app.security.authentication import verify_internal_secret
from app.services.search.concept_search import rank_documents, understand_query
from app.services.skills.taxonomy import get_taxonomy
from app.versions import SEARCH_VERSION

router = APIRouter(prefix="/api/v1/search", dependencies=[Depends(verify_internal_secret)])


@router.post("/understand", response_model=QueryResponse)
def understand(payload: QueryRequest):
    return QueryResponse(understanding=understand_query(payload.query))


@router.post("/rank", response_model=RankResponse)
def rank(payload: RankRequest):
    return RankResponse(
        results=rank_documents(payload),
        search_version=SEARCH_VERSION,
        taxonomy_version=get_taxonomy().version,
    )
