export type UserRole = 'candidate' | 'company' | 'admin';

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext?: boolean;
  hasPrev?: boolean;
  truncated?: boolean;
  notSearchable?: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  meta?: PaginationMeta;
  message?: string;
}

export interface ResumeItem {
  _id: string;
  filename: string;
  size?: number;
  isDefault: boolean;
  uploadedAt: string;
}

export interface EducationItem {
  institution: string;
  degree: string;
  field?: string;
  startYear?: number | null;
  endYear?: number | null;
}

export interface ExperienceItem {
  company: string;
  title: string;
  startDate?: string | null;
  endDate?: string | null;
  isCurrent?: boolean;
  description?: string;
}

export interface UserProfile {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  isEmailVerified?: boolean;
  /** The shared account of the public demo. */
  isDemo?: boolean;
  education?: EducationItem[];
  experience?: ExperienceItem[];
  headline?: string;
  phone?: string;
  bio?: string;
  skills?: string[];
  location?: { city?: string; state?: string; country?: string };
  links?: { portfolio?: string; linkedin?: string; github?: string };
  resumes?: ResumeItem[];
  talentDiscovery?: { isDiscoverable: boolean; consentedAt?: string | null };
  isProfileComplete?: boolean;
  createdAt?: string;
}

export interface Company {
  _id: string;
  name: string;
  description: string;
  industry: string;
  size?: string;
  website?: string;
  location?: { city?: string; state?: string; country?: string };
  isVerified: boolean;
  /** Invented for the public demo. */
  isDemo?: boolean;
  verificationStatus?: 'pending' | 'approved' | 'rejected';
  verificationReason?: string;
  user?: { _id?: string; name: string; email?: string; isEmailVerified?: boolean };
}

export interface Job {
  _id: string;
  title: string;
  description: string;
  requirements: string[];
  skills: string[];
  jobType: 'full-time' | 'part-time' | 'contract' | 'internship' | 'remote';
  experienceLevel: 'entry' | 'mid' | 'senior' | 'lead' | 'manager';
  salary?: { min?: number | null; max?: number | null; currency?: string; isVisible?: boolean };
  location?: { city?: string; state?: string; country?: string; isRemote?: boolean };
  applicationDeadline: string;
  status: 'active' | 'paused' | 'closed' | 'draft';
  totalApplications: number;
  createdAt?: string;
  isModerated?: boolean;
  moderationReason?: string | null;
  company?: Company;
}

export type ApplicationStatus =
  | 'pending'
  | 'reviewed'
  | 'shortlisted'
  | 'interview_scheduled'
  | 'accepted'
  | 'rejected'
  | 'withdrawn';

export interface Application {
  _id: string;
  job: Job;
  candidate: UserProfile;
  company: Company;
  coverLetter?: string;
  /** False when no resume file is stored, so there is nothing to open or evaluate. */
  hasResume?: boolean;
  status: ApplicationStatus;
  statusHistory?: Array<{ status: string; note?: string; changedAt: string }>;
  notes?: Array<{ _id?: string; text: string; createdAt: string }>;
  createdAt: string;
  statusUpdatedAt?: string;
}

export interface Interview {
  _id: string;
  application: string;
  job?: { _id: string; title: string };
  company?: { _id: string; name: string };
  candidate?: { _id: string; name: string; email?: string };
  scheduledAt: string;
  timezone: string;
  type: 'video' | 'phone' | 'onsite';
  locationOrLink?: string;
  notes?: string;
  status: 'scheduled' | 'rescheduled' | 'cancelled' | 'completed';
  cancellationReason?: string;
}

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  metadata?: { applicationId?: string; jobId?: string; interviewId?: string; resumeId?: string; companyId?: string };
}

export interface AuditEventItem {
  _id: string;
  actor?: { name: string; role: string };
  action: string;
  targetType: string;
  targetId: string;
  createdAt: string;
}

export interface ResumeAnalysis {
  _id: string;
  resumeId: string;
  processingStatus: 'PENDING' | 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'RETRYING' | 'CANCELLED';
  parserVersion: string;
  processingError?: string | null;
  isOutdated?: boolean;
  extractionMetadata?: { warnings?: string[] };
  extractedData?: {
    summary?: string | null;
    skill_profile?: SkillProfileItem[];
    skills?: {
      technical: string[];
      tools: string[];
      languages: string[];
      frameworks: string[];
    };
    experience?: Array<{
      title?: string | null;
      company?: string | null;
      duration?: string | null;
      description?: string[];
      skills_used?: string[];
    }>;
    projects?: Array<{ name?: string | null; description?: string | null; technologies?: string[] }>;
  } | null;
  updatedAt: string;
}

export interface JobAnalysis {
  _id: string;
  analysisStatus: ResumeAnalysis['processingStatus'];
  parsedRequirements?: {
    requirements?: Array<{ label: string; kind: RequirementKind; evidence?: string | null }>;
    /** Only for the job's owner and admins. Never changes estimates. */
    llm_review?: {
      status: 'completed' | 'failed' | 'skipped';
      reason?: string | null;
      skills: Array<{ label: string; kind: 'required' | 'preferred'; evidence: string; also_found_by_rules: boolean }>;
      notice: string;
    } | null;
  } | null;
}

export interface SkillEvidence {
  section: string;
  text: string;
  matched_text: string;
  context?: string | null;
  last_used?: string | null;
}

export interface SkillProfileItem {
  id: string;
  name: string;
  category: string;
  technical: boolean;
  confidence: number;
  evidence: SkillEvidence[];
}

export type RequirementKind = 'required' | 'preferred';
export type RequirementStatus = 'matched' | 'implied' | 'related' | 'missing';

export interface RequirementResult {
  label: string;
  kind: RequirementKind;
  status: RequirementStatus;
  via?: string | null;
  demonstrated: boolean;
  evidence: SkillEvidence[];
  note?: string | null;
}

export interface MatchDimension {
  score: number;
  weight?: number;
  applicable?: boolean;
  note?: string | null;
  matched: string[];
  missing: string[];
  evidence: string[];
}

export interface GapAnalysis {
  target: { type: 'job' | 'role'; title: string; notice?: string | null };
  evidence: Array<{ skill: string; kind: RequirementKind; demonstrated: boolean; evidence: SkillEvidence[] }>;
  gaps: Array<{
    skill: string;
    kind: RequirementKind;
    type: 'not_found' | 'related_only' | 'listed_only';
    recommendation: { action: string; reason: string };
  }>;
  experience_note?: string | null;
  summary: string;
  limitations: string[];
}

interface SearchUnderstanding {
  requirements: Array<{ label: string; kind: RequirementKind }>;
}

export interface SmartJobSearchResult {
  mode: 'concept' | 'meaning' | 'keyword';
  understanding: SearchUnderstanding | null;
  results: Array<{
    job: Job;
    matched: Array<{ label: string; status: RequirementStatus; via: string[] }>;
  }>;
}

export interface TalentSearchResult {
  understanding: SearchUnderstanding;
  canSearchDiscoverable: boolean;
  notice: string;
  candidates: Array<{
    relationship: 'applicant' | 'discoverable';
    name: string;
    headline: string | null;
    relevance: number;
    requirements: Array<{
      label: string;
      kind: RequirementKind;
      status: RequirementStatus;
      via: string[];
      demonstrated: boolean;
      evidence: Array<Pick<SkillEvidence, 'section' | 'text' | 'context'>>;
    }>;
    applications: Array<{ _id: string; status: ApplicationStatus; jobId: string | null; jobTitle: string }>;
  }>;
}

export interface RecommendedJobsResult {
  recommendations: Array<{
    job: Job;
    overallScore: number;
    confidence: 'high' | 'medium' | 'low';
    matched: string[];
    missing: string[];
    explanation: string;
  }>;
  notConsidered: number;
  truncated: boolean;
  notice: string;
}

export interface JobMatchResult {
  _id: string;
  evaluationStatus?: 'scored' | 'insufficient_data';
  isOutdated?: boolean;
  overallScore: number;
  scoreVersion: string;
  requirements?: RequirementResult[];
  confidence?: { level: 'high' | 'medium' | 'low'; score: number; factors: string[] } | null;
  notice?: string | null;
  dimensions: Record<
    'required_skills' | 'preferred_skills' | 'experience_relevance' | 'project_relevance',
    MatchDimension
  >;
  strengths: string[];
  skillGaps: string[];
  recommendations: string[];
  limitations: string[];
  explanation: string;
  createdAt: string;
}
