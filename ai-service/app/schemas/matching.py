from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.job import ParsedJob
from app.schemas.resume import ParsedResume, SkillEvidence

RequirementStatus = Literal["matched", "implied", "related", "missing"]


class DimensionScore(BaseModel):
    score: float
    weight: float  # Weight actually used, after inapplicable dimensions are removed.
    applicable: bool = True
    matched: list[str] = Field(default_factory=list)
    missing: list[str] = Field(default_factory=list)
    evidence: list[str] = Field(default_factory=list)
    note: str | None = None


class MatchDimensions(BaseModel):
    required_skills: DimensionScore
    preferred_skills: DimensionScore
    experience_relevance: DimensionScore
    project_relevance: DimensionScore


class RequirementResult(BaseModel):
    label: str
    kind: Literal["required", "preferred"]
    options: list[str]
    status: RequirementStatus
    credit: float = Field(ge=0, le=1)
    via: str | None = None  # Name of the candidate skill the status rests on.
    demonstrated: bool = False  # Seen in experience or projects, not just listed.
    evidence: list[SkillEvidence] = Field(default_factory=list)
    note: str | None = None


class MatchConfidence(BaseModel):
    level: Literal["high", "medium", "low"]
    score: float = Field(ge=0, le=1)
    factors: list[str] = Field(default_factory=list)


class MatchEvaluationRequest(BaseModel):
    parsed_resume: ParsedResume
    parsed_job: ParsedJob
    as_of: date | None = None  # Only affects how long a current role has lasted.


class MatchEvaluationResult(BaseModel):
    status: Literal["scored", "insufficient_data"] = "scored"
    overall_score: float = Field(ge=0, le=100)
    score_version: str
    taxonomy_version: str
    processing_mode: str
    dimensions: MatchDimensions
    requirements: list[RequirementResult] = Field(default_factory=list)
    confidence: MatchConfidence
    strengths: list[str] = Field(default_factory=list)
    skill_gaps: list[str] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    explanation: str
    decision_support_notice: str = (
        "This compatibility estimate is decision-support only and must not be used "
        "to automatically reject or shortlist candidates. It is not a probability of being hired."
    )
    as_of: date
    generated_at: str


class MatchEvaluationResponse(BaseModel):
    success: bool = True
    match: MatchEvaluationResult


class ExplainRequest(BaseModel):
    job_title: str = Field(max_length=300)
    requirements: list[RequirementResult] = Field(max_length=200)
    # Set only when the candidate agreed to this one request.
    external_processing_consent: bool = False


class FitPoint(BaseModel):
    skill: str
    status: RequirementStatus
    demonstrated: bool
    sentence: str


class FitExplanation(BaseModel):
    """Wording from a language model. The score and the requirement results stay the result of record."""

    status: Literal["completed", "failed", "skipped"]
    reason: str | None = None
    provider: str
    model: str | None = None
    points: list[FitPoint] = Field(default_factory=list)
    dropped_count: int = 0  # Sentences removed because the rules did not support them.


class ExplainResponse(BaseModel):
    success: bool = True
    explanation: FitExplanation


class RecommendJob(BaseModel):
    ref: str = Field(max_length=80)
    parsed_job: ParsedJob


class RecommendRequest(BaseModel):
    parsed_resume: ParsedResume
    jobs: list[RecommendJob] = Field(max_length=100)
    limit: int = Field(default=10, ge=1, le=50)
    as_of: date | None = None


class Recommendation(BaseModel):
    ref: str
    overall_score: float = Field(ge=0, le=100)
    confidence: Literal["high", "medium", "low"]
    matched: list[str]
    missing: list[str]
    explanation: str


class RecommendResponse(BaseModel):
    success: bool = True
    results: list[Recommendation]
    score_version: str
    taxonomy_version: str
