import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Icon } from '../../components/ui/Icon';
import { ConfirmButton, Message, Pager } from '../../components/ui/Controls';
import { Card, PageHeader, Segments } from '../../components/ui/Page';
import { EmptyState, ErrorState, LoadingState, StatusBadge } from '../../components/ui/StateViews';
import { toast } from '../../components/ui/Toasts';
import { apiRequest, ApiError } from '../../services/api/client';
import { dateTime, errorText, placeText, salaryText, sentence, shortDate, words } from '../../services/format';
import type { Application, ApplicationStatus } from '../../types/api';
import { InterviewRow } from '../interviews/InterviewRow';
import { useInterviews } from '../interviews/useInterviews';
import { StatusTrack } from './StatusTrack';

const MEANING: Record<ApplicationStatus, string> = {
  pending: 'The employer has not marked it as read yet.',
  reviewed: 'The employer has read it and not decided.',
  shortlisted: 'The employer wants to take a closer look.',
  interview_scheduled: 'You have been invited to an interview.',
  accepted: 'The employer accepted your application.',
  rejected: 'The employer decided to go on without you.',
  withdrawn: 'You withdrew this application.',
};
const isDecided = (status: ApplicationStatus) => ['accepted', 'rejected', 'withdrawn'].includes(status);

function useWithdraw(onDone?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/applications/${id}/withdraw`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Application withdrawn.');
      onDone?.();
      ['my-applications', 'interviews', 'recommended-jobs'].forEach((key) => void queryClient.invalidateQueries({ queryKey: [key] }));
    },
  });
}

const WithdrawButton: React.FC<{ application: Application; withdraw: ReturnType<typeof useWithdraw> }> = ({ application, withdraw }) =>
  application.status === 'accepted' || application.status === 'withdrawn' ? null : (
    <ConfirmButton
      label="Withdraw"
      question="Withdraw and delete this application? Its interviews are cancelled."
      disabled={withdraw.isPending}
      onConfirm={() => withdraw.mutate(application._id)}
    />
  );

export const CandidateApplicationsPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [view, setView] = useState('all');
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['my-applications', page],
    queryFn: () => apiRequest<{ applications: Application[] }>(`/applications/my?limit=20&page=${page}`),
  });
  const withdraw = useWithdraw();
  const all = data?.data.applications || [];
  // The API cannot filter these, so the views are offered only when the whole list is on the page.
  const isWhole = (data?.meta?.totalPages ?? 1) <= 1;
  const apps = isWhole && view !== 'all' ? all.filter((a) => isDecided(a.status) === (view === 'decided')) : all;

  return (
    <>
      <PageHeader title="My applications" guide="applications" description="Where each application stands. Employers decide, and you are notified when something changes." />
      <div className="stack">
        {withdraw.error && <Message value={{ ok: false, text: errorText(withdraw.error) }} />}
        {isWhole && all.length > 1 && (
          <div>
            <Segments label="Show" value={view} onChange={setView} options={[['all', 'All'], ['active', 'In progress'], ['decided', 'Decided']]} />
          </div>
        )}
        {isLoading && <LoadingState />}
        {error && <ErrorState message={errorText(error)} onRetry={() => void refetch()} />}
        {data && all.length === 0 && (
          <EmptyState
            title="No applications yet"
            description="When you apply for a job, you can follow it here."
            action={<Link to="/candidate/jobs" className="btn btn-primary"><Icon name="search" size={16} />Find a job</Link>}
          />
        )}
        {all.length > 0 && apps.length === 0 && <EmptyState title="None in this view" />}
        {apps.length > 0 && (
          <div className="rows">
            {apps.map((app) => (
              <article key={app._id} aria-label={app.job?.title || 'Job no longer available'}>
                <div className="ai-row">
                  <div>
                    <h2 className="record-title"><Link to={`/candidate/applications/${app._id}`}>{app.job?.title || 'Job no longer available'}</Link></h2>
                    <p className="muted ui">{app.company?.name} · Applied {shortDate(app.createdAt)}</p>
                    <p className="ui">{MEANING[app.status]}</p>
                    {app.hasResume === false && <p className="muted ui">No resume file attached</p>}
                  </div>
                  <StatusBadge status={app.status} />
                </div>
                <StatusTrack application={app} />
                <div className="record-actions"><WithdrawButton application={app} withdraw={withdraw} /></div>
              </article>
            ))}
          </div>
        )}
        <Pager meta={data?.meta} onPage={setPage} />
      </div>
    </>
  );
};

export const CandidateApplicationPage: React.FC = () => {
  const { applicationId = '' } = useParams<{ applicationId: string }>();
  const navigate = useNavigate();
  const [resumeError, setResumeError] = useState('');
  const withdraw = useWithdraw(() => navigate('/candidate/applications', { replace: true }));
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['application', applicationId],
    queryFn: () => apiRequest<{ application: Application }>(`/applications/${applicationId}`),
    retry: (count, err) => count < 1 && !(err instanceof ApiError && err.status < 500),
  });
  const interviewsQ = useInterviews();
  const back = { to: '/candidate/applications', label: 'All applications' };

  if (isLoading) return <LoadingState />;
  if (error instanceof ApiError && [400, 403, 404].includes(error.status)) {
    return (
      <EmptyState
        isPage title="Application not found" description="It may have been withdrawn."
        action={<Link to={back.to} className="btn btn-primary"><Icon name="inbox" size={16} />See your applications</Link>}
      />
    );
  }
  if (error || !data) return <ErrorState message={errorText(error)} onRetry={() => void refetch()} />;

  const app = data.data.application;
  const interviews = (interviewsQ.data?.data.interviews || []).filter((iv) => iv.application === app._id);
  const salary = salaryText(app.job?.salary);
  const openResume = async () => {
    try {
      const res = await apiRequest<{ resumeUrl: string }>(`/applications/${app._id}/resume`);
      setResumeError('');
      window.open(res.data.resumeUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setResumeError(errorText(err));
    }
  };

  return (
    <>
      <PageHeader
        title={app.job?.title || 'Job no longer available'}
        description={app.company?.name}
        back={back}
        actions={<><StatusBadge status={app.status} /><WithdrawButton application={app} withdraw={withdraw} /></>}
      />
      <div className="stack">
        {withdraw.error && <Message value={{ ok: false, text: errorText(withdraw.error) }} />}
        <div className="split">
          <div className="stack">
            <Card title="Progress" icon="path" className="card-accent">
              <div className="stack">
                <p>{MEANING[app.status]}</p>
                <StatusTrack application={app} />
                <ol className="timeline">
                  {(app.statusHistory || []).map((h, i) => (
                    <li key={i}>
                      <span className="what">{h.status === 'pending' ? 'Application sent' : words(h.status)}</span>
                      <span className="when">{dateTime(h.changedAt)}</span>
                      {h.note && h.status !== 'pending' && <span>{h.note}</span>}
                    </li>
                  ))}
                </ol>
              </div>
            </Card>
            <Card title="Interviews" icon="calendar">
              {interviewsQ.isLoading && <LoadingState rows={1} />}
              {interviewsQ.error && <ErrorState message={errorText(interviewsQ.error)} onRetry={() => void interviewsQ.refetch()} />}
              {interviewsQ.data && interviews.length === 0 && <p className="muted ui">None for this application.</p>}
              <ul className="list">{interviews.map((iv) => <li key={iv._id}><InterviewRow interview={iv} who={iv.company?.name} /></li>)}</ul>
            </Card>
            {app.coverLetter && <Card title="Your cover letter"><p className="prose">{app.coverLetter}</p></Card>}
          </div>
          <div className="stack">
            <Card title="The job" icon="briefcase">
              <div className="stack">
                <dl className="facts">
                  <div><dt>Applied</dt><dd>{shortDate(app.createdAt)}</dd></div>
                  <div><dt>Location</dt><dd>{placeText(app.job?.location)}</dd></div>
                  {app.job?.jobType && <div><dt>Job type</dt><dd>{sentence(app.job.jobType)}</dd></div>}
                  {salary && <div><dt>Salary</dt><dd>{salary}</dd></div>}
                </dl>
                {app.job && <p className="ui"><Link to={`/candidate/jobs/${app.job._id}`}>Read the job again</Link></p>}
              </div>
            </Card>
            <Card title="Resume you sent" icon="file">
              {app.hasResume === false ? <p className="muted ui">No resume file attached</p> : (
                <div className="stack">
                  {resumeError && <Message value={{ ok: false, text: resumeError }} />}
                  <div><button type="button" className="btn btn-secondary" onClick={() => void openResume()}>Open resume</button></div>
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </>
  );
};
