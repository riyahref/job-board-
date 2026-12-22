import React from 'react';
import { RingArc } from '../../components/ui/motion';
import type {
  JobMatchResult,
  RequirementResult,
  RequirementStatus,
  ResumeAnalysis,
  SkillEvidence,
  SkillProfileItem,
} from '../../types/api';

const STATUS: Record<RequirementStatus, { text: string; tone: string }> = {
  matched: { text: 'Found', tone: 'badge-success' },
  implied: { text: 'Implied', tone: 'badge-info' },
  related: { text: 'Related only', tone: 'badge-warning' },
  missing: { text: 'Not found', tone: 'badge-danger' },
};

const SECTION: Record<string, string> = {
  experience: 'Experience',
  project: 'Project',
  skills: 'Skills list',
  summary: 'Summary',
  education: 'Education',
  certification: 'Certification',
  other: 'Resume',
};

export const RequirementBadge: React.FC<{ status: RequirementStatus; demonstrated?: boolean }> = ({
  status,
  demonstrated,
}) => {
  const { text, tone } = STATUS[status];
  const listedOnly = status === 'matched' && demonstrated === false;
  return <span className={`badge ${listedOnly ? 'badge-info' : tone}`}>{listedOnly ? 'Listed' : text}</span>;
};

export const EvidenceList: React.FC<{ evidence: Pick<SkillEvidence, 'section' | 'text' | 'context'>[] }> = ({
  evidence,
}) =>
  evidence.length === 0 ? null : (
    <details className="ai-evidence">
      <summary>Evidence ({evidence.length})</summary>
      <ul>
        {evidence.map((e, i) => (
          <li key={i}>
            <strong>{SECTION[e.section] || 'Resume'}:</strong> “{e.text}”
            {e.context && e.context !== e.text && <span className="muted"> ({e.context})</span>}
          </li>
        ))}
      </ul>
    </details>
  );

export const CoverageBar: React.FC<{ label: string; value: number; note?: string | null }> = ({
  label,
  value,
  note,
}) => (
  <div>
    <div className="ai-row ui">
      <span>{label}</span>
      <strong>{Math.round(value)}%</strong>
    </div>
    <div
      className="ai-bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
    >
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
    {note && <small className="muted">{note}</small>}
  </div>
);

const RequirementGroup: React.FC<{ title: string; items: RequirementResult[] }> = ({ title, items }) =>
  items.length === 0 ? null : (
    <section>
      <h3>{title}</h3>
      <ul className="ai-list">
        {items.map((r) => (
          <li key={`${r.kind}-${r.label}`}>
            <div className="ai-row">
              <span>{r.label}</span>
              <RequirementBadge status={r.status} demonstrated={r.demonstrated} />
            </div>
            {r.note && <small className="muted">{r.note}</small>}
            <EvidenceList evidence={r.evidence} />
          </li>
        ))}
      </ul>
    </section>
  );

const DIMENSIONS = [
  ['required_skills', 'Required skills'],
  ['preferred_skills', 'Preferred skills'],
  ['experience_relevance', 'Relevant experience'],
  ['project_relevance', 'Project relevance'],
] as const;

export const MatchBreakdown: React.FC<{ match: JobMatchResult }> = ({ match }) => {
  const requirements = match.requirements || [];
  const scored = match.evaluationStatus !== 'insufficient_data';
  return (
    <div className="ai-panel" data-testid="match-breakdown">
      {match.isOutdated && (
        <p className="muted ui">
          The job or scoring method has changed since this was calculated. Evaluate again to refresh it.
        </p>
      )}
      {scored ? (
        <div className="score">
          <strong className="score-lens"><RingArc value={match.overallScore} />{Math.round(match.overallScore)}/100</strong>
          <div>
            {match.confidence && <span className="badge">{match.confidence.level} confidence</span>}
            <p className="gap-above">{match.explanation}</p>
          </div>
        </div>
      ) : (
        <div>
          <strong>Not enough information for a score</strong>
          <p>{match.explanation}</p>
        </div>
      )}

      {scored && (
        <div className="grid-2">
          {DIMENSIONS.filter(([key]) => match.dimensions[key]?.applicable !== false).map(([key, label]) => {
            const d = match.dimensions[key];
            const weight = d.weight ? ` (${Math.round(d.weight * 100)}% of score)` : '';
            return <CoverageBar key={key} label={`${label}${weight}`} value={d.score} note={d.note} />;
          })}
        </div>
      )}

      <RequirementGroup title="Required" items={requirements.filter((r) => r.kind === 'required')} />
      <RequirementGroup title="Preferred" items={requirements.filter((r) => r.kind === 'preferred')} />

      <details>
        <summary>About this estimate</summary>
        <ul className="bullets ui gap-above">
          {(match.confidence?.factors || []).map((f) => <li key={f}>{f}</li>)}
          {match.limitations.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </details>
      <small className="muted">
        {match.notice || 'Decision support only. Do not use it to reject or shortlist automatically.'}
      </small>
    </div>
  );
};

const groupByCategory = (skills: SkillProfileItem[]) => {
  const shown = (s: SkillProfileItem) => s.evidence.some((e) => e.section === 'experience' || e.section === 'project');
  return [
    { title: 'Shown in your experience or projects', items: skills.filter(shown) },
    { title: 'Mentioned, without an example', items: skills.filter((s) => !shown(s)) },
  ];
};

export const SkillProfilePanel: React.FC<{ analysis: ResumeAnalysis }> = ({ analysis }) => {
  const profile = analysis.extractedData?.skill_profile;
  if (!profile) {
    return <p className="muted">This resume was analyzed with an older version. Analyze it again to see skill evidence.</p>;
  }
  const warnings = analysis.extractionMetadata?.warnings || [];
  return (
    <div className="ai-panel" data-testid="skill-profile">
      {profile.length === 0 && <p className="ui">No recognizable skills were found in this resume.</p>}
      {groupByCategory(profile).map(({ title, items }) =>
        items.length === 0 ? null : (
          <section key={title}>
            <h3>{title}</h3>
            <ul className="ai-list ai-list-wide">
              {items.map((s) => (
                <li key={s.id}>
                  <div className="ai-row">
                    <span>{s.name}</span>
                    {s.category === 'uncategorized' && <span className="badge badge-warning">Not recognized</span>}
                  </div>
                  <EvidenceList evidence={s.evidence} />
                </li>
              ))}
            </ul>
          </section>
        )
      )}
      {warnings.length > 0 && <small className="muted">Notes: {warnings.join(' ')}</small>}
      <small className="muted">
        Read automatically from your resume by fixed rules. It can miss skills or misread a layout.
      </small>
    </div>
  );
};
