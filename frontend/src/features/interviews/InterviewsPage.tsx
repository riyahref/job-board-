import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import { useAuth } from '../../app/providers/AuthProvider';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/StateViews';
import { ConfirmButton, Message } from '../../components/ui/Controls';
import { Card, PageHeader, Segments } from '../../components/ui/Page';
import { toast } from '../../components/ui/Toasts';
import { errorText } from '../../services/format';
import type { Application, Interview } from '../../types/api';
import { InterviewRow } from './InterviewRow';
import { MonthView } from './MonthView';
import { isOpen, useInterviews } from './useInterviews';

const OPEN_APPLICATIONS = ['pending', 'reviewed', 'shortlisted', 'interview_scheduled'];
const MY_TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

interface Details {
  scheduledAt: string;
  type: Interview['type'];
  locationOrLink: string;
}

const DetailFields: React.FC<{ value: Details; onChange: (change: Partial<Details>) => void }> = ({ value, onChange }) => (
  <>
    <label>
      Date and time (your time, {MY_TIMEZONE})
      <input className="input" type="datetime-local" required value={value.scheduledAt} onChange={(e) => onChange({ scheduledAt: e.target.value })} />
    </label>
    <label>
      Type
      <select className="select" value={value.type} onChange={(e) => onChange({ type: e.target.value as Interview['type'] })}>
        <option value="video">Video</option>
        <option value="phone">Phone</option>
        <option value="onsite">Onsite</option>
      </select>
    </label>
    <label>
      Meeting link, phone number or address
      <input className="input" maxLength={500} value={value.locationOrLink} onChange={(e) => onChange({ locationOrLink: e.target.value })} />
    </label>
  </>
);

/** What a datetime-local input holds is the user's own clock; the API needs the exact moment. */
const toBody = (v: Details) => ({ ...v, scheduledAt: new Date(v.scheduledAt).toISOString(), timezone: MY_TIMEZONE });

const ScheduleForm: React.FC = () => {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const preselected = params.get('applicationId') || '';
  const [applicationId, setApplicationId] = useState(preselected);
  const [details, setDetails] = useState<Details>({ scheduledAt: '', type: 'video', locationOrLink: '' });

  const appsQ = useQuery({
    queryKey: ['company-applications', 'picker'],
    queryFn: () => apiRequest<{ applications: Application[] }>('/applications/company?limit=50'),
    retry: false,
  });
  // The list holds the newest only, so fetch the one that was chosen on the Applicants page.
  const chosenQ = useQuery({
    queryKey: ['application', preselected],
    queryFn: () => apiRequest<{ application: Application }>(`/applications/${preselected}`),
    enabled: Boolean(preselected),
  });

  const chosen = chosenQ.data?.data.application;
  const listed = (appsQ.data?.data.applications || []).filter((a) => a._id !== chosen?._id);
  const options = [...(chosen ? [chosen] : []), ...listed].filter((a) => OPEN_APPLICATIONS.includes(a.status));

  const mutation = useMutation({
    mutationFn: () => apiRequest('/interviews', { method: 'POST', body: JSON.stringify({ applicationId, ...toBody(details) }) }),
    onSuccess: () => {
      setApplicationId('');
      setDetails({ ...details, scheduledAt: '', locationOrLink: '' });
      setParams({}, { replace: true });
      ['interviews', 'company-applications', 'application'].forEach((key) => void qc.invalidateQueries({ queryKey: [key] }));
      toast('Interview scheduled. The candidate has been notified.');
    },
  });

  return (
    <Card title="Plan a new one">
      <form className="stack" onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }}>
        {mutation.error && <Message value={{ ok: false, text: errorText(mutation.error) }} />}
        {appsQ.error && <Message value={{ ok: false, text: errorText(appsQ.error) }} />}
        <div>
          <label>
            Applicant
            <select
              className="select" required aria-describedby="applicant-hint"
              value={options.some((a) => a._id === applicationId) ? applicationId : ''}
              onChange={(e) => setApplicationId(e.target.value)}
            >
              <option value="">Select a person</option>
              {options.map((a) => <option key={a._id} value={a._id}>{a.candidate?.name} — {a.job?.title}</option>)}
            </select>
          </label>
          <span className="hint" id="applicant-hint">
            The newest are listed. For someone else, open them under <Link to="/recruiter/applicants">Applicants</Link> first.
          </span>
        </div>
        <DetailFields value={details} onChange={(change) => setDetails({ ...details, ...change })} />
        <button type="submit" className="btn btn-primary" disabled={mutation.isPending}>
          {mutation.isPending ? 'Scheduling...' : 'Schedule Interview'}
        </button>
      </form>
    </Card>
  );
};

const InterviewItem: React.FC<{ interview: Interview }> = ({ interview: iv }) => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const canManage = user?.role === 'company' || user?.role === 'admin';
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState<Details>({ scheduledAt: '', type: iv.type, locationOrLink: iv.locationOrLink || '' });

  const mutation = useMutation({
    mutationFn: ({ path = '', body }: { path?: string; body: object; done: string }) =>
      apiRequest(`/interviews/${iv._id}${path}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (_res, { done }) => {
      setEditing(false);
      void qc.invalidateQueries({ queryKey: ['interviews'] });
      toast(done);
    },
  });
  const who = { candidate: iv.company?.name, company: iv.candidate?.name, admin: [iv.candidate?.name, iv.company?.name].filter(Boolean).join(', ') };
  const link = user?.role === 'candidate'
    ? { to: `/candidate/applications/${iv.application}`, label: 'See your application' }
    : user?.role === 'company' ? { to: `/recruiter/applicants/${iv.application}`, label: 'See this person' } : null;

  return (
    <article className="stack" aria-label={`Interview for ${iv.job?.title}`}>
      <InterviewRow heading="h2" interview={iv} who={user ? who[user.role] : undefined} />
      {mutation.error && <Message value={{ ok: false, text: errorText(mutation.error) }} />}
      {editing ? (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); mutation.mutate({ body: toBody(details), done: 'Interview rescheduled. The candidate has been notified.' }); }}>
          <DetailFields value={details} onChange={(change) => setDetails({ ...details, ...change })} />
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={mutation.isPending}>Save new time</button>
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>Keep as it is</button>
          </div>
        </form>
      ) : (
        <div className="row">
          {canManage && isOpen(iv) && (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>Reschedule</button>
              {new Date(iv.scheduledAt) < new Date() && (
                <button type="button" className="btn btn-secondary" disabled={mutation.isPending} onClick={() => mutation.mutate({ body: { status: 'completed' }, done: 'Interview marked as done.' })}>
                  Mark as done
                </button>
              )}
              <ConfirmButton
                label="Cancel"
                question="Cancel this interview?"
                confirmLabel="Cancel interview"
                reason="Reason, shown to the candidate (optional)"
                disabled={mutation.isPending}
                onConfirm={(reason) => mutation.mutate({ path: '/cancel', body: { reason }, done: 'Interview cancelled.' })}
              />
            </>
          )}
          {link && <Link className="ui" to={link.to}>{link.label}</Link>}
        </div>
      )}
    </article>
  );
};

export const InterviewsPage: React.FC = () => {
  const { user } = useAuth();
  const [view, setView] = useState('upcoming');
  const [selected, setSelected] = useState('');
  const { data, isLoading, error, refetch } = useInterviews();
  const isRecruiter = user?.role === 'company';

  const all = data?.data.interviews || [];
  // A cancelled one stays here until its time has passed, so that nobody misses that it is off.
  const upcoming = all.filter((iv) => new Date(iv.scheduledAt) > new Date()).reverse();
  const shown = view === 'upcoming' ? upcoming
    : view === 'past' ? all.filter((iv) => !upcoming.includes(iv))
      : all.filter((iv) => iv._id === selected);

  const list = (
    <div className="stack">
      <div><Segments label="View" value={view} onChange={setView} options={[['upcoming', 'Upcoming'], ['past', 'Past'], ['month', 'Month']]} /></div>
      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorText(error)} onRetry={() => void refetch()} />}
      {data && view === 'month' && <MonthView interviews={all} selected={selected} onSelect={setSelected} />}
      {data && shown.length === 0 && view !== 'month' && (
        <EmptyState
          title={view === 'upcoming' ? 'Nothing planned' : 'No past interviews'}
          description={view === 'past' ? undefined
            : isRecruiter ? 'Choose an applicant, a time and a way to meet.'
              : user?.role === 'candidate' ? 'When an employer invites you, the time and the link appear here.' : undefined}
          action={user?.role === 'candidate' && view === 'upcoming' && <Link to="/candidate/applications" className="btn btn-secondary">See your applications</Link>}
        />
      )}
      {shown.length > 0 && <div className="rows">{shown.map((iv) => <InterviewItem key={iv._id} interview={iv} />)}</div>}
      {(data?.meta?.total ?? 0) > all.length && <p className="muted small">Only the {all.length} with the latest dates are shown.</p>}
    </div>
  );

  return (
    <>
      <PageHeader title="Interviews" description="All times are shown in your own time zone." />
      {isRecruiter ? <div className="split">{list}<ScheduleForm /></div> : <div className="narrow">{list}</div>}
    </>
  );
};
