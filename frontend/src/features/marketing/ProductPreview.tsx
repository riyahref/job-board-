import React, { useState } from 'react';
import { Segments } from '../../components/ui/Page';
import { StatusBadge } from '../../components/ui/StateViews';
import type { JobMatchResult, MatchDimension, ResumeAnalysis, SkillEvidence } from '../../types/api';
import { MatchBreakdown, SkillProfilePanel } from '../ai/AiComponents';

/* Invented data in the product's own components, so that the preview cannot promise what the product does not show. */

const line = (section: string, text: string): SkillEvidence => ({ section, text, matched_text: text });
const part = (score: number, weight: number): MatchDimension => ({ score, weight, applicable: true, matched: [], missing: [], evidence: [] });

const MATCH: JobMatchResult = {
  _id: 'example',
  evaluationStatus: 'scored',
  overallScore: 72,
  scoreVersion: 'example',
  confidence: { level: 'medium', score: 0.7, factors: ['One position has no dates, so years of experience are uncertain.'] },
  dimensions: {
    required_skills: part(67, 0.55),
    preferred_skills: part(50, 0.1),
    experience_relevance: part(96, 0.25),
    project_relevance: part(60, 0.1),
  },
  requirements: [
    { label: 'Python', kind: 'required', status: 'matched', demonstrated: true, evidence: [line('experience', 'Built Python services that settle card payments for small shops')] },
    { label: 'PostgreSQL', kind: 'required', status: 'matched', demonstrated: true, evidence: [line('experience', 'Moved three years of order history to PostgreSQL with no downtime')] },
    { label: 'Terraform', kind: 'required', status: 'missing', demonstrated: false, evidence: [], note: 'Not found in the resume.' },
    { label: 'Docker', kind: 'preferred', status: 'matched', demonstrated: false, evidence: [line('skills', 'Python, PostgreSQL, Docker, Git')] },
  ],
  strengths: [], skillGaps: [], recommendations: [],
  limitations: ['The estimate compares texts. It does not measure how good someone is at the work.'],
  explanation: '2 of 3 required skills were found, both with examples from work.',
  createdAt: '',
};

const skill = (name: string, evidence: SkillEvidence) => ({ id: name, name, category: 'tool', technical: true, confidence: 1, evidence: [evidence] });
const ANALYSIS: ResumeAnalysis = {
  _id: 'example', resumeId: 'example', processingStatus: 'COMPLETED', parserVersion: 'example', updatedAt: '',
  extractedData: {
    skill_profile: [
      skill('Python', line('experience', 'Built Python services that settle card payments for small shops')),
      skill('PostgreSQL', line('experience', 'Moved three years of order history to PostgreSQL with no downtime')),
      skill('Docker', line('skills', 'Python, PostgreSQL, Docker, Git')),
    ],
  },
};

const DashboardView: React.FC = () => (
  <div className="grid-2">
    <section className="stack stack-tight">
      <h3>Jobs that suit your resume</h3>
      <ul className="list">
        {[['Backend engineer', 'Orbit Pay · Pune', '72/100', 'Found: Python, PostgreSQL', 'Not found: Terraform'], ['Data platform engineer', 'Northwind Tools · Remote', '64/100', 'Found: Python, PostgreSQL', 'Not found: Airflow, dbt']].map(([title, place, score, found, missing]) => (
          <li key={title}>
            <div className="ai-row"><strong>{title}</strong><span className="badge badge-info">{score}</span></div>
            <p className="muted ui">{place}</p>
            <p className="ui">{found}</p>
            <p className="muted ui">{missing}</p>
          </li>
        ))}
      </ul>
    </section>
    <section className="stack stack-tight">
      <h3>Recent applications</h3>
      <ul className="list">
        {[['Payments engineer', 'interview_scheduled'], ['API developer', 'reviewed'], ['Platform engineer', 'pending']].map(([title, status]) => (
          <li key={title} className="ai-row"><span>{title}</span><StatusBadge status={status} /></li>
        ))}
      </ul>
    </section>
  </div>
);

const ApplicantView: React.FC = () => (
  <div className="stack">
    <div className="ai-row">
      <div><h3 className="record-title">Asha Rao</h3><p className="muted ui">Backend engineer</p></div>
      <StatusBadge status="shortlisted" />
    </div>
    <div className="grid-2">
      <section className="stack stack-tight">
        <h3>History</h3>
        <ol className="timeline">
          <li><span className="what">Applied</span><span className="when">Monday</span></li>
          <li><span className="what">Reviewed</span><span className="when">Tuesday</span></li>
          <li><span className="what">Shortlisted by Rohan</span><span className="when">Wednesday</span></li>
        </ol>
      </section>
      <section className="stack stack-tight">
        <h3>Private notes</h3>
        <p className="ui">Strong on databases. Ask about infrastructure, the resume does not mention Terraform.</p>
        <p className="muted small">Candidates never see these.</p>
      </section>
    </div>
    <p className="ui">2 of 3 required skills were found, both with examples from work. The estimate stays beside the person; it never moves them.</p>
  </div>
);

const VIEWS: Record<string, { tab: string; text: string; view: React.ReactNode }> = {
  match: { tab: 'Match', text: 'A candidate compares a resume with one job. Open “Evidence” to read the line behind each answer.', view: <MatchBreakdown match={MATCH} /> },
  skills: { tab: 'Skills', text: 'What a resume shows in use, kept apart from what it only names.', view: <SkillProfilePanel analysis={ANALYSIS} /> },
  dashboard: { tab: 'Dashboard', text: 'A candidate’s start page: jobs worth reading, and where each application stands.', view: <DashboardView /> },
  applicant: { tab: 'Applicant', text: 'A recruiter reviews a person: history, notes and evidence in one place.', view: <ApplicantView /> },
};

export const ProductPreview: React.FC = () => {
  const [view, setView] = useState('match');
  return (
    <div className="preview">
      <div className="preview-side">
        <Segments label="Choose a screen" value={view} onChange={setView} options={Object.entries(VIEWS).map(([id, v]) => [id, v.tab])} />
        <p className="preview-text" aria-live="polite">{VIEWS[view].text}</p>
      </div>
      <div className="preview-window" data-reveal>
        <div className="preview-chrome">
          <span className="preview-dots" aria-hidden="true"><i /><i /><i /></span>
          <span>HireLens · {VIEWS[view].tab}</span>
          <span className="badge">Example data</span>
        </div>
        <div className="preview-screen" key={view}>{VIEWS[view].view}</div>
      </div>
    </div>
  );
};
