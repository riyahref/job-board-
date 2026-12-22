import { apiRequest } from '../../services/api/client';
import type { RequirementStatus, SkillEvidence } from '../../types/api';

export type AtsSection = 'summary' | 'skills' | 'experience' | 'projects' | 'education' | 'layout';

export interface AtsKeyword {
  label: string;
  kind: 'required' | 'preferred';
  status: RequirementStatus;
  demonstrated: boolean;
  note?: string | null;
  asked_in?: string | null;
  evidence: SkillEvidence[];
}

export interface AtsReport {
  status: 'scored' | 'insufficient_data';
  score: number;
  band: 'strong' | 'fair' | 'weak';
  summary: string;
  job_title: string;
  parts: Array<{ key: string; label: string; points: number; out_of: number; note: string }>;
  keywords: AtsKeyword[];
  checks: Array<{ label: string; status: 'pass' | 'warn' | 'fail'; detail: string; section: AtsSection }>;
  fixes: Array<{ section: AtsSection; priority: 'high' | 'medium' | 'low'; title: string; detail: string; gain: number }>;
  warnings: string[];
  notice: string;
}

export interface AtsAdvice {
  status: 'completed' | 'failed' | 'skipped';
  reason?: string | null;
  sections: Array<{ section: AtsSection; advice: string }>;
  rewrites: Array<{ section: AtsSection; context?: string | null; before: string; after: string; reason: string; new_words: string[] }>;
  extra_requirements: Array<{ name: string; quote: string; in_resume: boolean }>;
  dropped_count: number;
}

/** What is checked. Kept with the result, so that advice is about the same file and job. */
export interface AtsInput {
  jobTitle: string;
  jobDescription: string;
  file: File | null;
  resumeId: string;
}

const toForm = ({ jobTitle, jobDescription, file, resumeId }: AtsInput) => {
  const body = new FormData();
  body.append('jobTitle', jobTitle.trim());
  body.append('jobDescription', jobDescription.trim());
  if (file) body.append('resume', file);
  else body.append('resumeId', resumeId);
  return body;
};

export const checkResume = async (input: AtsInput) =>
  (await apiRequest<{ report: AtsReport }>('/ai/ats', { method: 'POST', body: toForm(input) })).data.report;

export const askAdvice = async (input: AtsInput) => {
  const body = toForm(input);
  body.append('consent', 'true');
  return (await apiRequest<{ advice: AtsAdvice }>('/ai/ats/advice', { method: 'POST', body })).data.advice;
};
