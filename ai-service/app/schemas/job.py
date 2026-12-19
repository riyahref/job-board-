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
