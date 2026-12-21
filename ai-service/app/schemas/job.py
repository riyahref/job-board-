from typing import Annotated, Literal

from pydantic import BaseModel, Field

ShortText = Annotated[str, Field(max_length=2000)]


class ExperienceRequirements(BaseModel):
    minimum_years: int | None = None
    maximum_years: int | None = None


class SkillRequirement(BaseModel):
    """One thing the job asks for. Several options mean any one of them is enough."""

    options: list[str] = Field(min_length=1, max_length=20)
    label: str
    kind: Literal["required", "preferred"]
    source: Literal["recruiter_skills", "requirements", "description", "role_profile", "query"]
    evidence: str | None = None


class ReviewedSkill(BaseModel):
    skill_id: str = Field(max_length=200)
    label: str = Field(max_length=200)
    kind: Literal["required", "preferred"]
    evidence: str = Field(max_length=400)  # Quoted from the posting; checked before it is kept.
    also_found_by_rules: bool


class LlmJobReview(BaseModel):
    """A language model's reading, for the recruiter. Estimates never use it."""

    status: Literal["completed", "failed", "skipped"]
    reason: str | None = None  # Error code when not completed.
    provider: str
    model: str | None = None
    skills: list[ReviewedSkill] = Field(default_factory=list, max_length=60)
    rejected_count: int = 0  # Answers dropped because the posting did not support them.
    notice: str = "Suggestions from a language model, each checked against the posting. They do not change estimates."


class ParsedJob(BaseModel):
    title: str
    seniority: str | None = None
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    requirements: list[SkillRequirement] = Field(default_factory=list, max_length=200)
    responsibilities: list[str] = Field(default_factory=list)
    experience_requirements: ExperienceRequirements = Field(default_factory=ExperienceRequirements)
    education_requirements: list[str] = Field(default_factory=list)
    technologies: list[str] = Field(default_factory=list)
    employment_type: str | None = None
    parser_version: str = "1.0.0-deterministic"
    processing_mode: str = "non_llm_deterministic"
    taxonomy_version: str | None = None
    warnings: list[str] = Field(default_factory=list)
    llm_review: LlmJobReview | None = None


class JobParseRequest(BaseModel):
    title: str = Field(max_length=300)
    description: str = Field(max_length=20_000)
    requirements: list[ShortText] = Field(default_factory=list, max_length=100)
    skills: list[ShortText] = Field(default_factory=list, max_length=100)
    job_type: str | None = None
    experience_level: str | None = None


class JobParseResponse(BaseModel):
    success: bool = True
    parsed_job: ParsedJob
