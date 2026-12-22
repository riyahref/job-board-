import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StateViews';
import { errorText } from '../../services/format';
import type { Job, SmartJobSearchResult } from '../../types/api';
import { JobCard } from '../jobs/JobCard';

/** Search jobs in plain words. Falls back to keyword search on the server when needed. */
export const SmartJobSearch: React.FC<{ base?: string; actionFor?: (job: Job) => React.ReactNode }> = ({ base = '/jobs', actionFor }) => {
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
    <div className="stack">
      <form
        className="toolbar smart-search"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(text.trim());
        }}
      >
        <label className="grow">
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
      {!isFetching && error && <ErrorState message={errorText(error)} onRetry={() => void refetch()} />}
      {!isFetching && result && (
        <>
          <p className="muted ui" role="status">
            {result.mode === 'concept' && result.understanding
              ? `Matched on skills: ${result.understanding.requirements.map((r) => r.label).join(', ')}`
              : result.mode === 'meaning'
                ? 'No job names a skill from your search. These are the closest in meaning.'
                : 'Showing keyword results.'}
          </p>
          {result.results.length === 0 && (
            <EmptyState title="No jobs found" description="Try naming a skill or a job title." />
          )}
          <div className="grid-2">
            {result.results.map(({ job, matched }) => (
              <JobCard key={job._id} job={job} base={base} action={actionFor?.(job)}>
                {matched.length > 0 && (
                  <p className="ui why-line">
                    <strong>Why:</strong> {matched
                      .map((m) => (m.status === 'matched' ? m.label : `${m.label} (through ${m.via.join(', ')})`))
                      .join('; ')}
                  </p>
                )}
              </JobCard>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
