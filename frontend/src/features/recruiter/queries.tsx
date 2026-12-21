import React from 'react';
import { Link } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Note } from '../../components/ui/Page';
import { apiRequest, ApiError } from '../../services/api/client';
import { words } from '../../services/format';
import type { Application, ApplicationStatus, Company, Job } from '../../types/api';

export const useMyCompany = () =>
  useQuery({
    queryKey: ['my-company'],
    queryFn: () =>
      apiRequest<{ company: Company }>('/companies/me/profile')
        .then((r) => r.data.company as Company | null)
        // "Not found" is an answer. Other errors are not, so they must not look like "no company yet".
        .catch((err) => {
          if (err instanceof ApiError && err.status === 404) return null;
          throw err;
        }),
  });

export const NeedsCompany: React.FC = () => (
  <Note tone="warning">
    Complete your <Link to="/recruiter/company">Company Profile</Link> before posting jobs.
  </Note>
);

/** The newest 100 jobs, for counting and for choosing one. */
export const useMyJobs = () =>
  useQuery({
    queryKey: ['my-jobs', 'all'],
    queryFn: () => apiRequest<{ jobs: Job[] }>('/jobs/my/posted?limit=100'),
  });

/** One of the recruiter's own jobs, or null. The public address does not answer for drafts, so this reads the own list. */
export const useMyJob = (id: string) =>
  useQuery({
    queryKey: ['my-jobs', 'one', id],
    queryFn: async () => {
      for (let page = 1; ; page += 1) {
        const { data, meta } = await apiRequest<{ jobs: Job[] }>(`/jobs/my/posted?limit=100&page=${page}`);
        const job = data.jobs.find((j) => j._id === id);
        if (job) return job;
        if (!meta || page >= meta.totalPages) return null;
      }
    },
  });

export const STATUSES: ApplicationStatus[] = ['pending', 'reviewed', 'shortlisted', 'interview_scheduled', 'accepted', 'rejected'];

/** How many applications are in each status, for one job or for all. The API has no summary, so each is counted by itself. */
export function useStatusCounts(enabled: boolean, jobId = '') {
  const queries = useQueries({
    queries: STATUSES.map((status) => ({
      queryKey: ['company-applications', 'count', status, jobId],
      queryFn: () => apiRequest<{ applications: Application[] }>(`/applications/company?limit=1&status=${status}${jobId ? `&jobId=${jobId}` : ''}`),
      enabled,
    })),
  });
  const counts = queries.map((q) => q.data?.meta?.total ?? 0);
  return {
    counts,
    total: counts.reduce((a, b) => a + b, 0),
    isLoading: queries.some((q) => q.isLoading),
    error: queries.find((q) => q.error)?.error,
    refetch: () => queries.forEach((q) => void q.refetch()),
  };
}

/** One bar for each status. Each opens the people in it. */
export const StatusBars: React.FC<{ counts: number[]; jobId?: string }> = ({ counts, jobId }) => {
  const most = Math.max(1, ...counts);
  return (
    <ul className="bars">
      {STATUSES.map((status, i) => (
        <li key={status}>
          <Link to={`/recruiter/applicants?status=${status}${jobId ? `&jobId=${jobId}` : ''}`}>
            <span className="bar-label">{words(status)}</span>
            <span className="bar-track" aria-hidden="true">
              <span className={counts[i] ? '' : 'is-zero'} style={{ width: `${(counts[i] / most) * 100}%` }} />
            </span>
            <span className="bar-value">{counts[i]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
};
