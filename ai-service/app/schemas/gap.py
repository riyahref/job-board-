from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.schemas.job import ParsedJob
from app.schemas.resume import ParsedResume, SkillEvidence


class GapRequest(BaseModel):
    parsed_resume: ParsedResume
    parsed_job: ParsedJob | None = None
    role_id: str | None = Field(default=None, max_length=80)
    as_of: date | None = None
    # Set only when the candidate agreed to this one request.
    external_processing_consent: bool = False

    @model_validator(mode="after")
    def one_target(self):
        if (self.parsed_job is None) == (self.role_id is None):
            raise ValueError("Provide exactly one of parsed_job or role_id.")
        return self


class GapTarget(BaseModel):
    type: Literal["job", "role"]
    title: str
    role_id: str | None = None
    notice: str | None = None


class EvidencedSkill(BaseModel):
    skill: str
    kind: Literal["required", "preferred"]
    demonstrated: bool
    via: str | None = None
    evidence: list[SkillEvidence] = Field(default_factory=list)


class GapRecommendation(BaseModel):
    action: str
    reason: str
    addresses: str  # Label of the gap this answers.


class SkillGap(BaseModel):
    skill: str
    kind: Literal["required", "preferred"]
    type: Literal["not_found", "related_only", "listed_only"]
    explanation: str
    builds_on: list[str] = Field(default_factory=list)
    evidence: list[SkillEvidence] = Field(default_factory=list)
    recommendation: GapRecommendation


class AdviceStep(BaseModel):
    skill: str
    advice: str


class LlmGapAdvice(BaseModel):
    """Wording from a language model. The gaps and recommendations above remain the result of record."""

    status: Literal["completed", "failed", "skipped"]
    reason: str | None = None
    provider: str
    model: str | None = None
    summary: str | None = None
    steps: list[AdviceStep] = Field(default_factory=list)
    dropped_count: int = 0


class GapAnalysis(BaseModel):
    target: GapTarget
    evidence: list[EvidencedSkill]
    gaps: list[SkillGap]
    experience_note: str | None = None
    summary: str
    limitations: list[str]
    gap_version: str
    taxonomy_version: str
    llm_advice: LlmGapAdvice | None = None


class GapResponse(BaseModel):
    success: bool = True
    analysis: GapAnalysis


class RoleSummary(BaseModel):
    id: str
    title: str


class RolesResponse(BaseModel):
    success: bool = True
    # Whether a language model may be offered to candidates here. The website asks for consent only then.
    llm_available: bool = False
    version: str
    notice: str
    roles: list[RoleSummary]
