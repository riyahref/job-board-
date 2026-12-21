import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import type { JobAnalysis } from '../../types/api';

const REVIEW_FAILURES: Record<string, string> = {
  cooling_down: 'it was paused after recent provider errors or limits',
  daily_limit: 'the daily allowance was used up',
  minute_limit: 'too many requests were made at once',
  busy: 'too many requests were made at once',
  rate_limited: 'the provider asked to slow down',
  timeout: 'the provider did not answer in time',
};

/** What a language model found that the rules did not: for the job's owner only, and never part of estimates. */
const ModelReview: React.FC<{ review: NonNullable<NonNullable<JobAnalysis['parsedRequirements']>['llm_review']> }> = ({ review }) => {
  if (review.status !== 'completed') {
    const why = (review.reason && REVIEW_FAILURES[review.reason]) || 'the provider gave no usable answer';
    return <p className="muted small">The language-model check did not run for this version of the job: {why}.</p>;
  }
  const missed = review.skills.filter((s) => !s.also_found_by_rules);
  if (missed.length === 0) return <p className="muted small">A language-model check found nothing beyond the skills above.</p>;
  return (
    <div className="stack stack-tight">
      <h3>Also mentioned in the text</h3>
      <p className="muted small">{review.notice} Add any that matter to the skills list so estimates use them.</p>
      <ul className="chips" aria-label="Also mentioned in the text">
        {missed.map((s) => <li key={s.label} className="chip" title={`“${s.evidence}”`}>{s.label}{s.kind === 'preferred' ? ' (preferred)' : ''}</li>)}
      </ul>
    </div>
  );
};

/** How the job text was understood: what is required and what is a bonus. Shows nothing until it was read. */
export const RequirementsRead: React.FC<{ jobId: string; showModelReview?: boolean }> = ({ jobId, showModelReview = false }) => {
  const { data } = useQuery({
    queryKey: ['job-analysis', jobId],
    queryFn: () => apiRequest<{ analysis: JobAnalysis }>(`/ai/jobs/${jobId}/analysis`),
    retry: false,
    staleTime: 60_000,
  });
  const analysis = data?.data.analysis;
  const read = analysis?.analysisStatus === 'COMPLETED' ? analysis.parsedRequirements?.requirements || [] : [];
  const group = (kind: 'required' | 'preferred') => [...new Set(read.filter((r) => r.kind === kind).map((r) => r.label))];
  const review = showModelReview && analysis?.analysisStatus === 'COMPLETED' ? analysis.parsedRequirements?.llm_review : null;
  if (read.length === 0 && !review) return null;

  return (
    <div className="stack divided">
      <p className="muted small">How HireLens reads this job. Estimates compare a resume with these skills.</p>
      {([['Required skills', 'required'], ['Preferred skills', 'preferred']] as const).map(([title, kind]) =>
        group(kind).length === 0 ? null : (
          <div key={kind} className="stack stack-tight">
            <h3>{title}</h3>
            <ul className="chips" aria-label={title}>{group(kind).map((label) => <li key={label} className="chip">{label}</li>)}</ul>
          </div>
        )
      )}
      {review && <ModelReview review={review} />}
    </div>
  );
};
