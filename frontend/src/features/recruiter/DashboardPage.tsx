import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Card, Kpis, Spotlight } from '../../components/ui/Page';
import { ErrorState, LoadingState, StatusBadge } from '../../components/ui/StateViews';
import { apiRequest } from '../../services/api/client';
import { errorText, shortDate } from '../../services/format';
import type { Application } from '../../types/api';
import { InterviewRow } from '../interviews/InterviewRow';
import { upcomingOf, useInterviews } from '../interviews/useInterviews';
import { NeedsCompany, StatusBars, STATUSES, useMyCompany, useMyJobs, useStatusCounts } from './queries';

export const RecruiterDashboardPage: React.FC = () => {
  const companyQ = useMyCompany();
  const hasCompany = Boolean(companyQ.data);
  const jobsQ = useMyJobs();
  const pipeline = useStatusCounts(hasCompany);
  const interviewsQ = useInterviews();
  const recentQ = useQuery({
    queryKey: ['company-applications', 'recent'],
    queryFn: () => apiRequest<{ applications: Application[] }>('/applications/company?limit=5'),
    enabled: hasCompany,
  });

  const ready = !companyQ.isLoading && !jobsQ.isLoading && !pipeline.isLoading;
  const upcoming = upcomingOf(interviewsQ.data?.data.interviews || []);
  const figures = ready && !(companyQ.error || jobsQ.error) ? [
    { label: 'Active jobs', value: (jobsQ.data?.data.jobs || []).filter((j) => j.status === 'active').length, to: '/recruiter/jobs', link: 'See your jobs' },
    { label: 'Waiting for review', value: pipeline.counts[STATUSES.indexOf('pending')], to: '/recruiter/applicants?status=pending', link: 'Review them' },
    { label: 'Interviews to come', value: upcoming.length, to: '/recruiter/interviews', link: 'See the calendar' },
    { label: 'All applications', value: pipeline.total, to: '/recruiter/applicants', link: 'See everyone' },
  ] : null;
  const header = (
    <Spotlight
      eyebrow="Recruiter workspace"
      title="Dashboard"
      description={companyQ.data ? `Hiring at ${companyQ.data.name}` : 'Your hiring at a glance.'}
      actions={hasCompany && <Link to="/recruiter/jobs/new" className="btn btn-primary">Post a job</Link>}
    >
      {figures && <Kpis items={figures} />}
    </Spotlight>
  );
  if (companyQ.isLoading || jobsQ.isLoading) return <>{header}<LoadingState message="Loading your dashboard..." /></>;
  const error = companyQ.error || jobsQ.error || interviewsQ.error || pipeline.error || recentQ.error;
  if (error) {
    const retry = () => { [companyQ, jobsQ, interviewsQ, pipeline, recentQ].forEach((q) => void q.refetch()); };
    return <>{header}<ErrorState message={errorText(error)} onRetry={retry} /></>;
  }

  const recent = recentQ.data?.data.applications || [];

  return (
    <>
      {header}
      <div className="stack stack-loose">
        {!hasCompany && <NeedsCompany />}
        <div className="split">
          <div className="stack">
            <Card title="Newest people" icon="users">
              {recentQ.isLoading && <LoadingState rows={2} />}
              {!recentQ.isLoading && recent.length === 0 && (
                <p className="muted ui">{hasCompany ? 'Nobody has applied yet. People appear here as soon as they do.' : 'People who apply for your jobs appear here.'}</p>
              )}
              <ul className="list">
                {recent.map((a) => (
                  <li key={a._id} className="ai-row">
                    <div>
                      <h3 className="record-title"><Link to={`/recruiter/applicants/${a._id}`}>{a.candidate?.name || 'Deactivated account'}</Link></h3>
                      <p className="muted ui">{a.job?.title} · {shortDate(a.createdAt)}</p>
                    </div>
                    <StatusBadge status={a.status} />
                  </li>
                ))}
              </ul>
            </Card>
            {hasCompany && (
              <Card title="Where applications stand" icon="layers">
                {pipeline.isLoading ? <LoadingState rows={2} /> : <StatusBars counts={pipeline.counts} />}
              </Card>
            )}
          </div>
          <div className="stack">
            <Card title="What is next" icon="calendar">
              {upcoming.length === 0 && <p className="muted ui">No interviews planned.</p>}
              <ul className="list">
                {upcoming.slice(0, 3).map((iv) => <li key={iv._id}><InterviewRow interview={iv} who={iv.candidate?.name} /></li>)}
              </ul>
            </Card>
            <Card title="Look further" icon="search" className="card-accent">
              <div className="stack stack-tight">
                <p className="ui">Describe the skills you need in your own words. Results show the resume line behind each skill.</p>
                <p className="ui"><Link to="/recruiter/talent">Search by skill</Link></p>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
};
