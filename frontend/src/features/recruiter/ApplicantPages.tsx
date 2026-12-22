import React, { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Icon } from '../../components/ui/Icon';
import { apiRequest, ApiError } from '../../services/api/client';
import { LoadingState, ErrorState, EmptyState, StatusBadge } from '../../components/ui/StateViews';
import { ConfirmButton, Message, Pager } from '../../components/ui/Controls';
import { Card, PageHeader } from '../../components/ui/Page';
import { toast } from '../../components/ui/Toasts';
import { asLink, dateTime, errorText, placeText, plural, shortDate, words } from '../../services/format';
import { fetchMatch } from '../ai/aiApi';
import { MatchBreakdown } from '../ai/AiComponents';
import { InterviewRow } from '../interviews/InterviewRow';
import { useInterviews } from '../interviews/useInterviews';
import type { Application, ApplicationStatus } from '../../types/api';
import { STATUSES, useMyJobs } from './queries';

/** The same rules as the API. Interviews are scheduled on their own page. */
const NEXT_STATUS: Record<ApplicationStatus, ApplicationStatus[]> = {
  pending: ['reviewed', 'shortlisted', 'accepted', 'rejected'],
  reviewed: ['shortlisted', 'accepted', 'rejected'],
  shortlisted: ['accepted', 'rejected'],
  interview_scheduled: ['accepted', 'rejected'],
  accepted: [],
  rejected: [],
  withdrawn: [],
};

const useApplication = (id: string) =>
  useQuery({
    queryKey: ['application', id],
    queryFn: () => apiRequest<{ application: Application }>(`/applications/${id}`),
    retry: (count, err) => count < 1 && !(err instanceof ApiError && err.status < 500),
  });

const Notes: React.FC<{ application: Application }> = ({ application }) => {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const { notes = [] } = application;
  const save = useMutation({
    mutationFn: () => apiRequest(`/applications/${application._id}/notes`, { method: 'POST', body: JSON.stringify({ text: note }) }),
    onSuccess: () => {
      setNote('');
      void qc.invalidateQueries({ queryKey: ['application', application._id] });
    },
  });
  return (
    <div className="stack">
      <p className="muted small">Candidates never see these.</p>
      {notes.length > 0 && (
        <ul className="list">
          {notes.map((n, i) => <li key={n._id || i} className="ui">{n.text} <span className="muted small">{dateTime(n.createdAt)}</span></li>)}
        </ul>
      )}
      {save.error && <Message value={{ ok: false, text: errorText(save.error) }} />}
      <form className="row" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <input
          className="input grow" required maxLength={1000} aria-label="New note"
          placeholder="Write a note" value={note} onChange={(e) => setNote(e.target.value)}
        />
        <button type="submit" className="btn btn-secondary" disabled={save.isPending}>Save Note</button>
      </form>
    </div>
  );
};

const CandidateFacts: React.FC<{ application: Application }> = ({ application: { candidate } }) => {
  if (!candidate) return <p className="muted ui">This account was deactivated.</p>;
  const links = Object.entries(candidate.links || {}).filter(([, url]) => asLink(url));
  return (
    <div className="stack">
      {candidate.headline && <p>{candidate.headline}</p>}
      {candidate.bio && <p className="prose ui">{candidate.bio}</p>}
      <dl className="facts">
        <div><dt>Contact</dt><dd>{[candidate.email, candidate.phone].filter(Boolean).join(' · ')}</dd></div>
        {candidate.location?.city && <div><dt>Location</dt><dd>{placeText(candidate.location)}</dd></div>}
        {Boolean(candidate.skills?.length) && <div><dt>Skills they named</dt><dd>{candidate.skills?.join(', ')}</dd></div>}
        {Boolean(candidate.experience?.length) && (
          <div><dt>Experience</dt>{candidate.experience?.map((x, i) => <dd key={i}>{x.title}, {x.company}{x.isCurrent ? ' (current)' : ''}</dd>)}</div>
        )}
        {Boolean(candidate.education?.length) && (
          <div><dt>Education</dt>{candidate.education?.map((x, i) => <dd key={i}>{x.degree}, {x.institution}</dd>)}</div>
        )}
      </dl>
      {links.length > 0 && (
        <div className="row ui">{links.map(([name, url]) => <a key={name} href={url} target="_blank" rel="noopener noreferrer">{words(name)}</a>)}</div>
      )}
    </div>
  );
};

const History: React.FC<{ application: Application }> = ({ application: { statusHistory = [] } }) => (
  <ol className="timeline">
    {statusHistory.map((h, i) => (
      <li key={i}>
        <span className="what">{h.status === 'pending' ? 'Applied' : words(h.status)}</span>
        <span className="when">{dateTime(h.changedAt)}</span>
      </li>
    ))}
  </ol>
);

const ApplicantDetails: React.FC<{ id: string }> = ({ id }) => {
  const { data, isLoading, error, refetch } = useApplication(id);
  if (isLoading) return <LoadingState rows={2} />;
  if (error || !data) return <ErrorState message={errorText(error)} onRetry={() => void refetch()} />;
  const { application } = data.data;
  return (
    <div className="grid-2 divided">
      <section className="stack stack-tight"><h3>Candidate</h3><CandidateFacts application={application} /></section>
      <div className="stack stack-loose">
        <section className="stack stack-tight"><h3>Cover letter</h3><p className="prose ui">{application.coverLetter || 'None.'}</p></section>
        <section className="stack stack-tight"><h3>History</h3><History application={application} /></section>
        <section className="stack stack-tight"><h3>Private notes</h3><Notes application={application} /></section>
      </div>
    </div>
  );
};

/** Opening the resume, asking for an estimate and moving the application on. Nothing here happens by itself. */
const ApplicantActions: React.FC<{ application: Application; children?: React.ReactNode }> = ({ application: app, children }) => {
  const qc = useQueryClient();
  const [problem, setProblem] = useState('');
  const fail = (err: unknown) => setProblem(errorText(err));

  const statusMut = useMutation({
    mutationFn: (status: ApplicationStatus) =>
      apiRequest(`/applications/${app._id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: (_res, status) => {
      toast(`Marked as ${words(status)}. The candidate has been notified.`);
      ['company-applications', 'application', 'interviews'].forEach((key) => void qc.invalidateQueries({ queryKey: [key] }));
    },
    onError: fail,
  });
  const matchMut = useMutation({ mutationFn: () => fetchMatch({ applicationId: app._id }), onError: fail });
  const openResume = async () => {
    try {
      const res = await apiRequest<{ resumeUrl: string }>(`/applications/${app._id}/resume`);
      setProblem('');
      window.open(res.data.resumeUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      fail(err);
    }
  };
  const next = NEXT_STATUS[app.status];

  return (
    <div className="applicant-actions">
      {problem && <Message value={{ ok: false, text: problem }} />}
      <div className="action-group" role="group" aria-label="Read">
        <span className="action-label" aria-hidden="true">Read</span>
        {app.hasResume === false
          ? <span className="muted ui">No resume file attached</span>
          : <button type="button" className="btn btn-secondary" onClick={() => void openResume()}>View Authorized Resume</button>}
        {app.hasResume !== false && (
          <button type="button" className="btn btn-secondary" disabled={matchMut.isPending} onClick={() => { setProblem(''); matchMut.mutate(); }}>
            {matchMut.isPending ? 'Evaluating...' : 'AI Compatibility'}
          </button>
        )}
        {children}
      </div>
      {next.length > 0 && (
        <div className="action-group" role="group" aria-label="Decide">
          <span className="action-label" aria-hidden="true">Decide</span>
          <Link className="btn btn-secondary" to={`/recruiter/interviews?applicationId=${app._id}`}><Icon name="calendar" size={16} />Schedule interview</Link>
          {next.map((status) =>
            status === 'accepted' || status === 'rejected' ? (
              // Final, and the candidate is told at once.
              <ConfirmButton
                key={status} label={`Mark ${status}`} danger={status === 'rejected'}
                question={`Mark as ${status}? This is final, and the candidate is told at once.`}
                disabled={statusMut.isPending} onConfirm={() => { setProblem(''); statusMut.mutate(status); }}
              />
            ) : (
              <button key={status} type="button" className="btn btn-secondary" disabled={statusMut.isPending} onClick={() => { setProblem(''); statusMut.mutate(status); }}>
                Mark {status}
              </button>
            )
          )}
        </div>
      )}
      {matchMut.isPending && <p className="ui" role="status">Comparing the resume with the job...</p>}
      {matchMut.data && !matchMut.isPending && <MatchBreakdown match={matchMut.data} />}
    </div>
  );
};

const ApplicantCard: React.FC<{ application: Application }> = ({ application: app }) => {
  const [open, setOpen] = useState(false);
  return (
    <article className="card stack" aria-label={`${app.candidate?.name}, ${app.job?.title}`}>
      <div className="ai-row">
        <div className="person">
          <span className="avatar" aria-hidden="true">{(app.candidate?.name || '?').slice(0, 1).toUpperCase()}</span>
          <div>
            <h2 className="record-title"><Link to={`/recruiter/applicants/${app._id}`}>{app.candidate?.name || 'Deactivated account'}</Link></h2>
            <p className="record-meta">{[app.job?.title, app.candidate?.email, `Applied ${shortDate(app.createdAt)}`].filter(Boolean).map((t) => <span key={t}>{t}</span>)}</p>
          </div>
        </div>
        <StatusBadge status={app.status} />
      </div>
      <ApplicantActions application={app}>
        <button type="button" className="btn btn-secondary" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="list" size={16} />{open ? 'Hide details' : 'Details and notes'}</button>
      </ApplicantActions>
      {open && <ApplicantDetails id={app._id} />}
    </article>
  );
};

export const RecruiterApplicantsPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const jobId = params.get('jobId') || '';
  const page = Number(params.get('page')) || 1;
  const set = (change: Record<string, string>) => {
    const next = Object.entries({ status, jobId, ...change }).filter(([, value]) => value);
    setParams(Object.fromEntries(next));
  };

  const query = new URLSearchParams({ page: String(page), ...(status ? { status } : {}), ...(jobId ? { jobId } : {}) }).toString();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['company-applications', query],
    queryFn: () => apiRequest<{ applications: Application[] }>(`/applications/company?${query}`),
  });
  const jobsQ = useMyJobs();
  const apps = data?.data.applications || [];
  const filtered = Boolean(status || jobId);

  return (
    <>
      <PageHeader title="Applicants" guide="applicants" description="Everyone who applied to you. You decide about each person; an estimate never does." />
      <div className="stack">
        <div className="toolbar filters">
          <select className="select" aria-label="Job" value={jobId} onChange={(e) => set({ jobId: e.target.value })}>
            <option value="">All jobs</option>
            {(jobsQ.data?.data.jobs || []).map((j) => <option key={j._id} value={j._id}>{j.title}</option>)}
          </select>
          <select className="select" aria-label="Status" value={status} onChange={(e) => set({ status: e.target.value })}>
            <option value="">Any status</option>
            {STATUSES.map((s) => <option key={s} value={s}>{words(s)}</option>)}
          </select>
          {data?.meta && <span className="toolbar-count" role="status">{plural(data.meta.total, 'person', 'people')}</span>}
        </div>
        {isLoading && <LoadingState />}
        {error && <ErrorState message={errorText(error)} onRetry={() => void refetch()} />}
        {data && apps.length === 0 && (
          <EmptyState
            title="No applicants found"
            description={filtered ? 'Nobody matches this job and status.' : 'People appear here as soon as they apply.'}
            action={filtered && <button type="button" className="btn btn-secondary" onClick={() => setParams({})}><Icon name="users" size={16} />Show everyone</button>}
          />
        )}
        {apps.map((app) => <ApplicantCard key={app._id} application={app} />)}
        <Pager meta={data?.meta} onPage={(p) => { set({ page: String(p) }); document.documentElement.scrollTop = 0; }} />
      </div>
    </>
  );
};

export const RecruiterApplicantPage: React.FC = () => {
  const { applicationId = '' } = useParams<{ applicationId: string }>();
  const { data, isLoading, error, refetch } = useApplication(applicationId);
  const interviewsQ = useInterviews();
  const back = { to: '/recruiter/applicants', label: 'All applicants' };

  if (isLoading) return <LoadingState />;
  if (error instanceof ApiError && [400, 403, 404].includes(error.status)) {
    return (
      <EmptyState
        isPage title="Application not found" description="The candidate may have withdrawn it."
        action={<Link to={back.to} className="btn btn-primary">See all applicants</Link>}
      />
    );
  }
  if (error || !data) return <ErrorState message={errorText(error)} onRetry={() => void refetch()} />;

  const app = data.data.application;
  const interviews = (interviewsQ.data?.data.interviews || []).filter((iv) => iv.application === app._id);
  return (
    <React.Fragment key={app._id}>
      <PageHeader
        title={app.candidate?.name || 'Deactivated account'}
        description={`Applied for ${app.job?.title || 'a job that was removed'} on ${shortDate(app.createdAt)}`}
        back={back}
        actions={<StatusBadge status={app.status} />}
      />
      <div className="split">
        <div className="stack">
          <Card title="Review" icon="eye" className="card-accent"><ApplicantActions application={app} /></Card>
          <Card title="Cover letter"><p className="prose">{app.coverLetter || 'None.'}</p></Card>
          <Card title="Private notes" icon="lock"><Notes application={app} /></Card>
        </div>
        <div className="stack">
          <Card title="Candidate" icon="user"><CandidateFacts application={app} /></Card>
          <Card title="Interviews" icon="calendar">
            {interviewsQ.isLoading && <LoadingState rows={1} />}
            {interviewsQ.error && <ErrorState message={errorText(interviewsQ.error)} onRetry={() => void interviewsQ.refetch()} />}
            {interviewsQ.data && interviews.length === 0 && <p className="muted ui">None yet.</p>}
            <ul className="list">{interviews.map((iv) => <li key={iv._id}><InterviewRow interview={iv} /></li>)}</ul>
          </Card>
          <Card title="History" icon="list"><History application={app} /></Card>
        </div>
      </div>
    </React.Fragment>
  );
};
