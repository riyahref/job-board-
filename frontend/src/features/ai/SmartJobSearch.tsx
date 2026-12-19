import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import { EmptyState, ErrorState, LoadingState, StatusBadge } from '../../components/ui/StateViews';
import type { SmartJobSearchResult } from '../../types/api';

/** Search jobs in plain words. Falls back to keyword search on the server when needed. */
export const SmartJobSearch: React.FC = () => {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');

  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ['smart-jobs', query],
    queryFn: () => apiRequest<SmartJobSearchResult>(`/jobs/smart-search?limit=20&q=${encodeURIComponent(query)}`),
    enabled: Boolean(query),
    retry: false,
  });
  const result = data?.data;

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <form
        className="card"
        style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'end' }}
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(text.trim());
        }}
      >
        <label style={{ flex: '1 1 260px' }}>
          Describe the job you want
          <input
            className="input"
            maxLength={300}
            placeholder="Remote Python work with message queues"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={!text.trim() || isFetching}>Search</button>
      </form>

      {isFetching && <LoadingState message="Searching jobs..." />}
      {!isFetching && error && <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />}
      {!isFetching && result && (
        <>
          <p className="ai-muted" style={{ margin: 0 }} role="status">
            {result.mode === 'concept' && result.understanding
              ? `Matched on skills: ${result.understanding.requirements.map((r) => r.label).join(', ')}`
              : 'Showing keyword results.'}
          </p>
          {result.results.length === 0 && (
            <EmptyState title="No jobs found" description="Try naming a skill or a job title." />
          )}
          <div className="grid-2">
            {result.results.map(({ job, matched }) => (
              <article key={job._id} className="card">
                <div className="ai-row">
                  <h2 style={{ margin: 0, fontSize: '1.1rem' }}><Link to={`/jobs/${job._id}`}>{job.title}</Link></h2>
                  <StatusBadge status={job.jobType} />
                </div>
                <p className="ai-muted" style={{ margin: '0.35rem 0' }}>{job.company?.name || 'Company'}</p>
                {matched.length > 0 && (
                  <p style={{ margin: 0, fontSize: '0.9rem' }}>
                    Why: {matched
                      .map((m) => (m.status === 'matched' ? m.label : `${m.label} (through ${m.via.join(', ')})`))
                      .join('; ')}
                  </p>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
