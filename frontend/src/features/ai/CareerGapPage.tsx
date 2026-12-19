import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest, ApiError } from '../../services/api/client';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StateViews';
import type { GapAnalysis, ResumeItem } from '../../types/api';
import { EvidenceList } from './AiComponents';

const GAP_LABEL = {
  not_found: { text: 'Not found', tone: 'badge-danger' },
  related_only: { text: 'Related experience', tone: 'badge-warning' },
  listed_only: { text: 'Needs an example', tone: 'badge-info' },
} as const;

/** Compare a resume with a role template, or with one job when opened with ?jobId=. */
export const CareerGapPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const jobId = params.get('jobId');
  const role = params.get('role') || '';
  const [resumeId, setResumeId] = useState('');

  const rolesQ = useQuery({
    queryKey: ['ai-roles'],
    queryFn: () => apiRequest<{ roles: { id: string; title: string }[]; notice: string }>('/ai/roles'),
  });
  const resumesQ = useQuery({
    queryKey: ['candidate-resumes'],
    queryFn: () => apiRequest<{ resumes: ResumeItem[] }>('/candidates/resumes'),
  });
  const target = jobId ? `jobId=${encodeURIComponent(jobId)}` : role ? `role=${encodeURIComponent(role)}` : '';
  const gapQ = useQuery({
    queryKey: ['career-gap', target, resumeId],
    queryFn: () =>
      apiRequest<{ analysis: GapAnalysis }>(`/ai/career-gap?${target}${resumeId ? `&resumeId=${resumeId}` : ''}`),
    enabled: Boolean(target),
    retry: false,
  });

  const resumes = resumesQ.data?.data.resumes || [];
  const gapError = gapQ.error as Error | null;
  const needsResume = gapError instanceof ApiError && (gapError.status === 409 || gapError.status === 404);
  const analysis = gapQ.data?.data.analysis;

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div className="card">
        <h1 style={{ marginTop: 0 }}>Career Gap Analysis</h1>
        <p className="ai-muted">See what your resume already shows for a role, and what it does not.</p>
        <div className="grid-2">
          <label>
            Target role
            <select
              className="select"
              value={jobId ? '' : role}
              onChange={(e) => setParams(e.target.value ? { role: e.target.value } : {})}
            >
              <option value="">{jobId ? 'Comparing with a job' : 'Choose a role'}</option>
              {(rolesQ.data?.data.roles || []).map((r) => (
                <option key={r.id} value={r.id}>{r.title}</option>
              ))}
            </select>
          </label>
          <label>
            Resume
            <select className="select" value={resumeId} onChange={(e) => setResumeId(e.target.value)}>
              <option value="">Default resume</option>
              {resumes.map((r) => <option key={r._id} value={r._id}>{r.filename}</option>)}
            </select>
          </label>
        </div>
        {rolesQ.error && <p role="alert" style={{ color: 'var(--danger)' }}>{(rolesQ.error as Error).message}</p>}
      </div>

      {!target && <EmptyState title="Choose a role to begin" description="Or open a job and select “See skill gaps”." />}
      {gapQ.isFetching && <LoadingState message="Comparing your resume..." />}
      {!gapQ.isFetching && gapError && (
        needsResume ? (
          <EmptyState
            title={gapError.message}
            action={<Link to="/candidate/resumes" className="btn btn-primary">Go to Resumes</Link>}
          />
        ) : (
          <ErrorState message={gapError.message} onRetry={() => void gapQ.refetch()} />
        )
      )}

      {!gapQ.isFetching && analysis && (
        <>
          <div className="card">
            <h2 style={{ marginTop: 0 }}>{analysis.target.title}</h2>
            <p>{analysis.summary}</p>
            {analysis.experience_note && <p>{analysis.experience_note}</p>}
            {analysis.target.notice && <small className="ai-muted">{analysis.target.notice}</small>}
          </div>

          <div className="grid-2">
            <section className="card">
              <h2 style={{ marginTop: 0 }}>What your resume shows</h2>
              {analysis.evidence.length === 0 ? (
                <p className="ai-muted">None of the listed skills were found.</p>
              ) : (
                <ul className="ai-list">
                  {analysis.evidence.map((e) => (
                    <li key={e.skill}>
                      <div className="ai-row">
                        <span>{e.skill}</span>
                        <span className={`badge ${e.demonstrated ? 'badge-success' : 'badge-info'}`}>
                          {e.demonstrated ? 'Shown in use' : 'Listed'}
                        </span>
                      </div>
                      <EvidenceList evidence={e.evidence} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card">
              <h2 style={{ marginTop: 0 }}>Suggested next steps</h2>
              {analysis.gaps.length === 0 ? (
                <p className="ai-muted">No gaps were found against the listed skills.</p>
              ) : (
                <ul className="ai-list">
                  {analysis.gaps.map((g) => (
                    <li key={g.skill}>
                      <div className="ai-row">
                        <span>
                          {g.skill} <small className="ai-muted">({g.kind})</small>
                        </span>
                        <span className={`badge ${GAP_LABEL[g.type].tone}`}>{GAP_LABEL[g.type].text}</span>
                      </div>
                      <p style={{ margin: '0.25rem 0' }}>{g.recommendation.action}</p>
                      <small className="ai-muted">{g.recommendation.reason}</small>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          <small className="ai-muted">{analysis.limitations.join(' ')}</small>
        </>
      )}
    </div>
  );
};
