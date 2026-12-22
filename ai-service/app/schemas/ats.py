from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.matching import RequirementStatus
from app.schemas.resume import SkillEvidence

AtsSection = Literal["summary", "skills", "experience", "projects", "education", "layout"]
Priority = Literal["high", "medium", "low"]


class AtsRequest(BaseModel):
    filename: str = Field(default="resume.pdf", max_length=255)
    content_base64: str
    job_title: str = Field(default="", max_length=200)
    job_description: str = Field(min_length=1, max_length=15_000)
    as_of: date | None = None


class AtsAdviceRequest(AtsRequest):
    # Set only when the person agreed to this one request.
    external_processing_consent: bool = False


class AtsPart(BaseModel):
    """One part of the score. Points are what the person sees; they add up to the total."""

    key: Literal["keywords", "proof", "structure", "writing"]
    label: str
    points: float
    out_of: float
    note: str


class AtsKeyword(BaseModel):
    label: str
    kind: Literal["required", "preferred"]
    status: RequirementStatus
    demonstrated: bool
    note: str | None = None
    asked_in: str | None = None  # The line of the job text it was read from.
    evidence: list[SkillEvidence] = Field(default_factory=list)


class AtsCheck(BaseModel):
    label: str
    status: Literal["pass", "warn", "fail"]
    detail: str
    section: AtsSection


class AtsFix(BaseModel):
    """A change the rules can justify, and what it would add to the score if it is true and made."""

    section: AtsSection
    priority: Priority
    title: str
    detail: str
    gain: float


class AtsReport(BaseModel):
    status: Literal["scored", "insufficient_data"] = "scored"
    score: int = Field(ge=0, le=100)
    band: Literal["strong", "fair", "weak"]
    summary: str
    job_title: str
    parts: list[AtsPart]
    keywords: list[AtsKeyword]
    checks: list[AtsCheck]
    fixes: list[AtsFix]
    warnings: list[str] = Field(default_factory=list)
    ats_version: str
    taxonomy_version: str
    notice: str = (
        "An estimate made by fixed rules. Every employer sets up its own system, so there is no official ATS score, "
        "and this is not a prediction of an interview."
    )


class AtsResponse(BaseModel):
    success: bool = True
    report: AtsReport


class SectionAdvice(BaseModel):
    section: AtsSection
    advice: str


class LineRewrite(BaseModel):
    section: AtsSection
    context: str | None = None
    before: str  # Taken from the resume by us, never from the model.
    after: str
    reason: str
    new_words: list[str] = Field(default_factory=list)  # Not in the original: the person has to check that they are true.


class ExtraRequirement(BaseModel):
    """Something the job asks for that the rules did not list. The quote is checked; the resume is searched by us."""

    name: str
    quote: str
    in_resume: bool


class AtsAdvice(BaseModel):
    status: Literal["completed", "failed", "skipped"]
    reason: str | None = None
    provider: str
    model: str | None = None
    sections: list[SectionAdvice] = Field(default_factory=list)
    rewrites: list[LineRewrite] = Field(default_factory=list)
    extra_requirements: list[ExtraRequirement] = Field(default_factory=list)
    dropped_count: int = 0  # Suggestions removed because the resume or the job did not support them.


class AtsAdviceResponse(BaseModel):
    success: bool = True
    advice: AtsAdvice
