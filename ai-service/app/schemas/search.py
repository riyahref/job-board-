from typing import Annotated, Literal

from pydantic import BaseModel, Field

from app.schemas.job import SkillRequirement

MAX_DOCUMENTS = 500
SkillId = Annotated[str, Field(max_length=80)]


class QueryRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)


class QueryFilters(BaseModel):
    minimum_years: int | None = None
    is_remote: bool | None = None
    job_type: str | None = None
    experience_level: str | None = None


class QueryUnderstanding(BaseModel):
    requirements: list[SkillRequirement] = Field(default_factory=list)
    excluded_skills: list[str] = Field(default_factory=list)
    filters: QueryFilters = Field(default_factory=QueryFilters)
    project_focus: bool = False
    text_terms: list[str] = Field(default_factory=list)
    # Every skill id worth retrieving: named, implying, or related.
    expanded_skill_ids: list[str] = Field(default_factory=list)
    search_version: str
    taxonomy_version: str


class QueryResponse(BaseModel):
    success: bool = True
    understanding: QueryUnderstanding


class DateSpan(BaseModel):
    start: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}$")
    end: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}$")
    is_current: bool = False


class RankDocument(BaseModel):
    """A job or resume reduced to skills. Carries no personal data; `ref` is opaque."""

    ref: str = Field(max_length=100)
    skills: list[SkillId] = Field(default_factory=list, max_length=500)
    demonstrated: list[SkillId] = Field(default_factory=list, max_length=500)
    project_skills: list[SkillId] = Field(default_factory=list, max_length=500)
    text: str = Field(default="", max_length=400)
    # Public text, such as a job description, to compare by meaning. Left empty for resumes.
    summary: str = Field(default="", max_length=2000)
    experience: list[DateSpan] = Field(default_factory=list, max_length=50)


class RankRequest(BaseModel):
    # The search as typed. Given, documents that no skill rule finds may still be found by meaning.
    query: str | None = Field(default=None, max_length=500)
    requirements: list[SkillRequirement] = Field(default_factory=list, max_length=200)
    excluded_skills: list[SkillId] = Field(default_factory=list, max_length=50)
    text_terms: list[str] = Field(default_factory=list, max_length=50)
    project_focus: bool = False
    minimum_years: int | None = Field(default=None, ge=0, le=60)
    documents: list[RankDocument] = Field(max_length=MAX_DOCUMENTS)


class RankedRequirement(BaseModel):
    label: str
    kind: Literal["required", "preferred"]
    status: Literal["matched", "implied", "related", "missing"]
    via: list[str] = Field(default_factory=list)  # Names, for display.
    via_ids: list[str] = Field(default_factory=list)
    demonstrated: bool = False


class RankedDocument(BaseModel):
    ref: str
    relevance: float = Field(ge=0, le=100)
    requirements: list[RankedRequirement] = Field(default_factory=list)
    matched_terms: list[str] = Field(default_factory=list)
    by_meaning: bool = False  # True when only the meaning was close and no skill rule matched.


class RankResponse(BaseModel):
    success: bool = True
    results: list[RankedDocument]
    search_version: str
    taxonomy_version: str
