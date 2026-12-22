import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { Icon } from '../../components/ui/Icon';
import { useAuth } from '../../app/providers/AuthProvider';
import { Pager } from '../../components/ui/Controls';
import { Note, PageHeader } from '../../components/ui/Page';
import { EmptyState, ErrorState, LoadingState, StatusBadge } from '../../components/ui/StateViews';
import { apiRequest, ApiError } from '../../services/api/client';
import { errorText } from '../../services/format';
import type { Job } from '../../types/api';
import { JobCard, SaveJobButton } from '../jobs/JobCard';
import { useSavedJobs } from '../jobs/savedJobs';

const PER_PAGE = 10;

export const SavedJobsPage: React.FC = () => {
  const { user } = useAuth();
  const { ids, toggle } = useSavedJobs(user?._id || '');
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(ids.length / PER_PAGE));
  const current = Math.min(page, totalPages);
  const shown = ids.slice((current - 1) * PER_PAGE, current * PER_PAGE);

  const jobs = useQueries({
    queries: shown.map((id) => ({
      queryKey: ['job', id],
      queryFn: () => apiRequest<{ job: Job }>(`/jobs/${id}`),
      retry: (count: number, err: Error) => count < 1 && !(err instanceof ApiError && err.status < 500),
    })),
  });

  return (
    <>
      <PageHeader title="Saved jobs" guide="savedJobs" description="Jobs you want to come back to." />
      {ids.length === 0 ? (
        <EmptyState
          title="Nothing saved yet"
          description="Select “Save” on a job to keep it here."
          action={<Link to="/candidate/jobs" className="btn btn-primary"><Icon name="search" size={16} />Browse jobs</Link>}
        />
      ) : (
        <div className="stack">
          <Note>This list is kept in this browser only. You will not see it on your other devices.</Note>
          {jobs.map(({ data, isLoading, error, refetch }, i) => {
            const id = shown[i];
            const job = data?.data.job;
            if (isLoading) return <LoadingState key={id} rows={2} />;
            if (job) {
              const ended = job.status !== 'active' || new Date(job.applicationDeadline) < new Date();
              return (
                <JobCard key={id} job={job} base="/candidate/jobs" action={<SaveJobButton jobId={id} title={job.title} />}>
                  {ended && <div><StatusBadge status="closed" /></div>}
                </JobCard>
              );
            }
            if (error instanceof ApiError && error.status === 404) {
              return (
                <article key={id} className="card ai-row" aria-label="Removed job">
                  <p className="ui">This job was removed by the company.</p>
                  <button type="button" className="btn btn-secondary" onClick={() => toggle(id)}>Remove from list</button>
                </article>
              );
            }
            return <ErrorState key={id} message={errorText(error)} onRetry={() => void refetch()} />;
          })}
          <Pager meta={{ total: ids.length, page: current, limit: PER_PAGE, totalPages }} onPage={setPage} />
        </div>
      )}
    </>
  );
};
