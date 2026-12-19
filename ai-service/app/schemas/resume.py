from typing import Literal

from pydantic import BaseModel, Field

EvidenceSection = Literal["experience", "project", "skills", "summary", "education", "certification", "other"]


class PersonalInfo(BaseModel):
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    location: str | None = None


class SkillsInfo(BaseModel):
    """Flat lists kept for existing API consumers. `ParsedResume.skill_profile` is richer."""

    technical: list[str] = Field(default_factory=list)
    tools: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=list)
    frameworks: list[str] = Field(default_factory=list)


class SkillEvidence(BaseModel):
    section: EvidenceSection
    text: str  # Quoted from the document, contact details removed.
    matched_text: str  # How the candidate wrote the skill.
    context: str | None = None  # Job or project the line belongs to.
    last_used: str | None = None  # YYYY-MM or "present", only from dated experience.


class SkillProfileItem(BaseModel):
    id: str
    name: str
    category: str
    technical: bool
    confidence: float = Field(ge=0, le=1)
    last_used: str | None = None
    evidence: list[SkillEvidence] = Field(default_factory=list)


class ExperienceItem(BaseModel):
    title: str | None = None
    company: str | None = None
    duration: str | None = None
    description: list[str] = Field(default_factory=list)
    skills_used: list[str] = Field(default_factory=list)
    start: str | None = None  # YYYY-MM
    end: str | None = None  # YYYY-MM, None when current or undated
    is_current: bool = False


class EducationItem(BaseModel):
    institution: str | None = None
    degree: str | None = None
    field: str | None = None
    graduation_year: int | None = None


class ProjectItem(BaseModel):
    name: str | None = None
    description: str | None = None
    technologies: list[str] = Field(default_factory=list)
    impact: str | None = None


class SourceMetadata(BaseModel):
    page_count: int | None = None
    extraction_method: str | None = None
    parser_version: str = "1.0.0-deterministic"
    processing_mode: str = "non_llm_deterministic"
    taxonomy_version: str | None = None
    sections_found: list[str] = Field(default_factory=list)


class ParsedResume(BaseModel):
    personal: PersonalInfo = Field(default_factory=PersonalInfo)
    summary: str | None = None
    skills: SkillsInfo = Field(default_factory=SkillsInfo)
    skill_profile: list[SkillProfileItem] = Field(default_factory=list)
    experience: list[ExperienceItem] = Field(default_factory=list)
    education: list[EducationItem] = Field(default_factory=list)
    projects: list[ProjectItem] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    achievements: list[str] = Field(default_factory=list)
    source_metadata: SourceMetadata = Field(default_factory=SourceMetadata)


class ResumeParseRequest(BaseModel):
    filename: str = Field(default="resume.pdf", max_length=255)
    content_base64: str
    content_type: str | None = None


class ResumeParseResponse(BaseModel):
    success: bool = True
    parsed_resume: ParsedResume
    warnings: list[str] = Field(default_factory=list)
