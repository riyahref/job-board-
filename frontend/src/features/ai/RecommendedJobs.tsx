import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest, ApiError } from '../../services/api/client';
import { errorText, placeText, salaryText } from '../../services/format';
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
    <section className="card" aria-labelledby="recommended">
      <h2 id="recommended" style={{ marginTop: 0 }}>Jobs that suit your resume</h2>
      {isLoading && <p role="status">Comparing your resume with open jobs...</p>}
      {error && (
        <p role={needsAnalysis ? undefined : 'alert'}>
          {errorText(error)} {needsAnalysis && <Link to="/candidate/resumes">Go to Resumes</Link>}
        </p>
      )}
      {result && (
        <>
          {result.recommendations.length === 0 && (
            <p>No open job asks for skills found in your resume right now. <Link to="/jobs">Browse all jobs</Link></p>
          )}
          <ul className="ai-list">
            {result.recommendations.map(({ job, overallScore, confidence, matched, missing }) => (
              <li key={job._id}>
                <div className="ai-row">
                  <span>
                    <Link to={`/jobs/${job._id}`}><strong>{job.title}</strong></Link> — {job.company?.name || 'Company'}
                  </span>
                  <span>{Math.round(overallScore)}/100 <small className="ai-muted">({confidence} confidence)</small></span>
                </div>
                <small className="ai-muted">{[placeText(job.location), salaryText(job.salary)].filter(Boolean).join(' • ')}</small>
                <div>Found: {matched.join(', ')}</div>
                {missing.length > 0 && (
                  <div>
                    Not found: {missing.join(', ')}{' '}
                    <Link to={`/candidate/career?jobId=${job._id}`} aria-label={`See skill gaps for ${job.title}`}>See gaps</Link>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <small className="ai-muted">
            {result.notice}
            {result.notConsidered > 0 && ` ${result.notConsidered} new jobs are still being read and are not included.`}
            {result.truncated && ' Only the newest jobs were compared.'}
          </small>
        </>
      )}
    </section>
  );
};
