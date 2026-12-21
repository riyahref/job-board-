import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Card } from '../../components/ui/Page';
import { LoadingState } from '../../components/ui/StateViews';
import { apiRequest, ApiError } from '../../services/api/client';
import { errorText, placeText, plural, salaryText } from '../../services/format';
import type { RecommendedJobsResult } from '../../types/api';

/** Open jobs that suit the default resume, each with the reasons. */
export const RecommendedJobs: React.FC = () => {
  const { data, isLoading, error } = useQuery({
    queryKey: ['recommended-jobs'],
    queryFn: () => apiRequest<RecommendedJobsResult>('/ai/recommended-jobs'),
    staleTime: 5 * 60_000, // Comparing up to 1000 jobs takes about a second.
    retry: false,
  });
  const result = data?.data;
  const needsAnalysis = error instanceof ApiError && error.status === 409;

  return (
    <Card title="Jobs that suit your resume" icon="spark">
      {isLoading && <LoadingState message="Comparing your resume with open jobs..." />}
      {error && (
        <p className="ui" role={needsAnalysis ? undefined : 'alert'}>
          {errorText(error)} {needsAnalysis && <Link to="/candidate/resume">Go to Resumes</Link>}
        </p>
      )}
      {result && (
        <div className="stack">
          {result.recommendations.length === 0 && (
            <p className="ui">No open job asks for skills found in your resume right now. <Link to="/candidate/jobs">Browse all jobs</Link></p>
          )}
          <ul className="list">
            {result.recommendations.slice(0, 5).map(({ job, overallScore, confidence, matched, missing }) => (
              <li key={job._id}>
                <div className="ai-row">
                  <h3 className="record-title"><Link to={`/candidate/jobs/${job._id}`}>{job.title}</Link></h3>
                  <span className="badge badge-info">{Math.round(overallScore)}/100, {confidence} confidence</span>
                </div>
                <p className="muted ui">{[job.company?.name || 'Company', placeText(job.location), salaryText(job.salary)].filter(Boolean).join(' · ')}</p>
                <p className="ui found-line">Found: {matched.join(', ')}</p>
                {missing.length > 0 && (
                  <p className="ui muted">
                    Not found: {missing.join(', ')}{' '}
                    <Link to={`/candidate/career?jobId=${job._id}`} aria-label={`See gaps for ${job.title}`}>See gaps</Link>
                  </p>
                )}
              </li>
            ))}
          </ul>
          <p className="muted small">
            {result.notice}
            {result.notConsidered > 0 && ` ${plural(result.notConsidered, 'new job')} still being read, not included.`}
            {result.truncated && ' Only the newest jobs were compared.'}
          </p>
        </div>
      )}
    </Card>
  );
};
