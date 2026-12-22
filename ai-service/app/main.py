import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from app.config.logging import get_logger
from app.config.settings import Settings, settings
from app.providers.llm.factory import get_provider
from app.security.authentication import internal_secret_problem
from app.api.routes.health import router as health_router
from app.api.routes.resume import router as resume_router
from app.api.routes.job import router as job_router
from app.api.routes.matching import router as matching_router
from app.api.routes.gap import router as gap_router
from app.api.routes.search import router as search_router
from app.api.routes.ats import router as ats_router

logger = get_logger("hirelens-ai.main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # A missing or published secret would let anyone call the service, so production stops here.
    problem = internal_secret_problem(settings)
    if problem:
        raise RuntimeError(f"Invalid configuration: {problem}")
    provider = get_provider()  # Wrong provider settings stop the service here, not at the first request.
    logger.info(f"HireLens AI service starting, language model: {provider.name} {provider.model or ''}".strip())
    yield
    logger.info("HireLens AI service shutting down")


def documentation_urls(config: Settings) -> dict:
    """The service is public, and its schema lists every internal endpoint, so production serves no documentation."""
    if config.production:
        return {"docs_url": None, "redoc_url": None, "openapi_url": None}
    return {}


app = FastAPI(title="HireLens AI Service", version="2.0.0", lifespan=lifespan, **documentation_urls(settings))


@app.middleware("http")
async def correlation_id_middleware(request: Request, call_next):
    corr_id = request.headers.get("X-Correlation-Id", str(uuid.uuid4()))
    response = await call_next(request)
    response.headers["X-Correlation-Id"] = corr_id
    return response


app.include_router(health_router)
app.include_router(resume_router)
app.include_router(job_router)
app.include_router(matching_router)
app.include_router(gap_router)
app.include_router(search_router)
app.include_router(ats_router)
