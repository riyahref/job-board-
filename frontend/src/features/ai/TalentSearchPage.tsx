import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Icon } from '../../components/ui/Icon';
import { apiRequest } from '../../services/api/client';
import { EmptyState, ErrorState, LoadingState, StatusBadge } from '../../components/ui/StateViews';
import { Pager } from '../../components/ui/Controls';
import { PageHeader } from '../../components/ui/Page';
import type { Job, TalentSearchResult } from '../../types/api';
import { CoverageBar, EvidenceList, RequirementBadge } from './AiComponents';

const EMPTY = { query: '', jobId: '', scope: 'all', demonstratedOnly: false };

export const TalentSearchPage: React.FC = () => {
  const [form, setForm] = useState(EMPTY);
  const [submitted, setSubmitted] = useState<typeof EMPTY | null>(null);
  const [page, setPage] = useState(1);

  const jobsQ = useQuery({
    queryKey: ['my-jobs'],
    queryFn: () => apiRequest<{ jobs: Job[] }>('/jobs/my/posted'),
  });
  const searchQ = useQuery({
    queryKey: ['talent-search', submitted, page],
    queryFn: () =>
      apiRequest<TalentSearchResult>('/talent/search', {
        method: 'POST',
        body: JSON.stringify({ ...submitted, jobId: submitted?.jobId || undefined, page }),
      }),
    enabled: Boolean(submitted),
    retry: false,
  });

  const result = searchQ.data?.data;
  const meta = searchQ.data?.meta;
  const canSearch = Boolean(form.query.trim() || form.jobId);

  return (
    <div>
      <PageHeader title="Find Talent" guide="talent" description="Your applicants, and candidates who chose to be found. Each skill comes with the resume line behind it." />
      <div className="stack">
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSubmitted({ ...form, query: form.query.trim() });
          }}
        >
          <label>
            Describe the skills you need
            <input
              className="input"
              maxLength={300}
              placeholder="Built backend APIs with Python, experience with distributed systems"
              value={form.query}
              onChange={(e) => setForm({ ...form, query: e.target.value })}
            />
          </label>
          <div className="grid-2">
            <label>
              Use requirements from
              <select className="select" value={form.jobId} onChange={(e) => setForm({ ...form, jobId: e.target.value })}>
                <option value="">No job</option>
                {(jobsQ.data?.data.jobs || []).map((j) => <option key={j._id} value={j._id}>{j.title}</option>)}
              </select>
            </label>
            <label>
              Search in
              <select className="select" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })}>
                <option value="all">Everyone available</option>
                <option value="applicants">My applicants</option>
                <option value="discoverable">Open to discovery</option>
              </select>
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={form.demonstratedOnly}
                onChange={(e) => setForm({ ...form, demonstratedOnly: e.target.checked })}
              />
              Only skills shown in experience or projects
            </label>
          </div>
          <div>
            <button type="submit" className="btn btn-primary" disabled={!canSearch || searchQ.isFetching}>
              <Icon name="search" size={16} />{searchQ.isFetching ? 'Searching...' : 'Search'}
            </button>
          </div>
        </form>

        {!submitted && (
          <EmptyState
            title="Search your applicants and opted-in candidates"
            description="Candidates who did not apply to you appear only if they chose to be discoverable."
          />
        )}
        {searchQ.isFetching && <LoadingState message="Searching..." />}
        {!searchQ.isFetching && searchQ.error && (
          <ErrorState message={(searchQ.error as Error).message} onRetry={() => void searchQ.refetch()} />
        )}

        {!searchQ.isFetching && result && (
          <>
            <div className="card stack stack-tight ui">
              <strong role="status">
                {meta?.total ?? result.candidates.length} {meta?.total === 1 ? 'person' : 'people'} found
              </strong>
              {result.understanding.requirements.length > 0 ? (
                <p>
                  Looking for: {result.understanding.requirements.map((r) => r.label).join(', ')}
                </p>
              ) : (
                <p>No known skills in this search, so only job titles and unrecognized skill names were compared.</p>
              )}
              {meta?.truncated && <p>Only the 5,000 most recently analyzed resumes were searched.</p>}
              {Boolean(meta?.notSearchable) && (
                <p>
                  {meta?.notSearchable} {meta?.notSearchable === 1 ? 'resume was' : 'resumes were'} not searched because
                  {' '}they are still being read or could not be read. Check <Link to="/recruiter/applicants">Applicants</Link> too.
                </p>
              )}
              {!result.canSearchDiscoverable && (
                <p>
                  Only your applicants are included until your <Link to="/recruiter/company">company</Link> is verified.
                </p>
              )}
              <small className="muted">{result.notice}</small>
            </div>

            {result.candidates.length === 0 && (
              <EmptyState title="No one matches this search" description="Try fewer or broader skills." />
            )}

            {result.candidates.map((c, i) => (
              <article key={`${c.name}-${i}`} className="card ai-panel">
                <div className="ai-row">
                  <div>
                    <h2 className="record-title">{c.name}</h2>
                    {c.headline && <span className="muted ui">{c.headline}</span>}
                  </div>
                  <span className={`badge ${c.relationship === 'applicant' ? 'badge-success' : 'badge-info'}`}>
                    {c.relationship === 'applicant' ? 'Applicant' : 'Open to discovery'}
                  </span>
                </div>
                <CoverageBar label="Relevance to this search" value={c.relevance} />
                <ul className="ai-list">
                  {c.requirements.map((r) => (
                    <li key={`${r.kind}-${r.label}`}>
                      <div className="ai-row">
                        <span>{r.label}</span>
                        <RequirementBadge status={r.status} demonstrated={r.demonstrated} />
                      </div>
                      {r.status !== 'matched' && r.via.length > 0 && (
                        <small className="muted">Through {r.via.join(', ')}</small>
                      )}
                      <EvidenceList evidence={r.evidence} />
                    </li>
                  ))}
                </ul>
                {c.applications.map((a) => (
                  <div key={a._id} className="ai-row ui">
                    <span>Applied for <Link to={`/recruiter/applicants/${a._id}`}>{a.jobTitle}</Link></span>
                    <StatusBadge status={a.status} />
                  </div>
                ))}
              </article>
            ))}

            <Pager meta={meta} onPage={setPage} />
          </>
        )}
      </div>
    </div>
  );
};
