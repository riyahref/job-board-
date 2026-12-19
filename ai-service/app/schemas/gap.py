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


class GapAnalysis(BaseModel):
    target: GapTarget
    evidence: list[EvidencedSkill]
    gaps: list[SkillGap]
    experience_note: str | None = None
    summary: str
    limitations: list[str]
    gap_version: str
    taxonomy_version: str


class GapResponse(BaseModel):
    success: bool = True
    analysis: GapAnalysis


class RoleSummary(BaseModel):
    id: str
    title: str


class RolesResponse(BaseModel):
    success: bool = True
    version: str
    notice: str
    roles: list[RoleSummary]
