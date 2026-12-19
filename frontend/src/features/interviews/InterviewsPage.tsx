import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import { useAuth } from '../../app/providers/AuthProvider';
import { LoadingState, ErrorState, EmptyState, StatusBadge } from '../../components/ui/StateViews';
import { ConfirmButton, MaybeLink, Message, Pager } from '../../components/ui/Controls';
import { dateTime, errorText } from '../../services/format';
import type { Application, Interview } from '../../types/api';

const OPEN_APPLICATIONS = ['pending', 'reviewed', 'shortlisted', 'interview_scheduled'];
const MY_TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const DetailFields: React.FC<{
  value: { scheduledAt: string; type: Interview['type']; locationOrLink: string };
  onChange: (change: Partial<{ scheduledAt: string; type: Interview['type']; locationOrLink: string }>) => void;
}> = ({ value, onChange }) => (
  <>
    <div className="grid-2">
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
    </div>
    <label>
      Meeting link, phone number or address
      <input className="input" maxLength={500} value={value.locationOrLink} onChange={(e) => onChange({ locationOrLink: e.target.value })} />
    </label>
  </>
);

/** What a datetime-local input holds is the user's own clock; the API needs the exact moment. */
const toBody = (v: { scheduledAt: string; type: string; locationOrLink: string }) => ({
  ...v, scheduledAt: new Date(v.scheduledAt).toISOString(), timezone: MY_TIMEZONE,
});

const ScheduleForm: React.FC<{ onDone: (text: string) => void }> = ({ onDone }) => {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const preselected = params.get('applicationId') || '';
  const [applicationId, setApplicationId] = useState(preselected);
  const [details, setDetails] = useState({ scheduledAt: '', type: 'video' as Interview['type'], locationOrLink: '' });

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
      void qc.invalidateQueries({ queryKey: ['interviews'] });
      void qc.invalidateQueries({ queryKey: ['company-applications'] });
      onDone('Interview scheduled. The candidate has been notified.');
    },
  });

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Schedule Interview</h2>
      {mutation.error && <Message value={{ ok: false, text: errorText(mutation.error) }} />}
      <form className="stack" onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }}>
        <label>
          Applicant
          <select className="select" required value={options.some((a) => a._id === applicationId) ? applicationId : ''} onChange={(e) => setApplicationId(e.target.value)}>
            <option value="">Select Applicant...</option>
            {options.map((a) => <option key={a._id} value={a._id}>{a.candidate?.name} — {a.job?.title}</option>)}
          </select>
        </label>
        <small className="ai-muted">Newest applicants. For someone else, use “Schedule interview” on the Applicants page.</small>
        <DetailFields value={details} onChange={(change) => setDetails({ ...details, ...change })} />
        <button type="submit" className="btn btn-primary" disabled={mutation.isPending}>
          {mutation.isPending ? 'Scheduling...' : 'Schedule Interview'}
        </button>
      </form>
    </div>
  );
};

const InterviewCard: React.FC<{ interview: Interview; canManage: boolean; onMessage: (ok: boolean, text: string) => void }> = ({
  interview: iv, canManage, onMessage,
}) => {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState({ scheduledAt: '', type: iv.type, locationOrLink: iv.locationOrLink || '' });
  const upcoming = iv.status === 'scheduled' || iv.status === 'rescheduled';

  const mutation = useMutation({
    mutationFn: ({ path = '', body }: { path?: string; body: object; done: string }) =>
      apiRequest(`/interviews/${iv._id}${path}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (_res, { done }) => {
      setEditing(false);
      void qc.invalidateQueries({ queryKey: ['interviews'] });
      onMessage(true, done);
    },
    onError: (err) => onMessage(false, errorText(err)),
  });

  return (
    <article className="card" aria-label={`Interview for ${iv.job?.title}`}>
      <div className="ai-row">
        <div>
          <strong>{iv.job?.title}</strong> ({iv.type}) — {canManage ? iv.candidate?.name : iv.company?.name}
          <p style={{ margin: '0.25rem 0' }}>{dateTime(iv.scheduledAt)} <span className="ai-muted">your time</span></p>
          {iv.locationOrLink && <p style={{ margin: '0.25rem 0', overflowWrap: 'anywhere' }}><MaybeLink text={iv.locationOrLink} /></p>}
          {iv.status === 'cancelled' && iv.cancellationReason && <p className="ai-muted" style={{ margin: 0 }}>{iv.cancellationReason}</p>}
        </div>
        <StatusBadge status={iv.status} />
      </div>
      {canManage && upcoming && !editing && (
        <div className="row">
          <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>Reschedule</button>
          {new Date(iv.scheduledAt) < new Date() && (
            <button type="button" className="btn btn-secondary" onClick={() => mutation.mutate({ body: { status: 'completed' }, done: 'Interview marked as done.' })}>
              Mark as done
            </button>
          )}
          <ConfirmButton
            label="Cancel"
            question="Cancel this interview?"
            confirmLabel="Cancel interview"
            reason="Reason, shown to the candidate (optional)"
            onConfirm={(reason) => mutation.mutate({ path: '/cancel', body: { reason }, done: 'Interview cancelled.' })}
          />
        </div>
      )}
      {editing && (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); mutation.mutate({ body: toBody(details), done: 'Interview rescheduled.' }); }}>
          <DetailFields value={details} onChange={(change) => setDetails({ ...details, ...change })} />
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={mutation.isPending}>Save new time</button>
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>Keep as it is</button>
          </div>
        </form>
      )}
    </article>
  );
};

export const InterviewsPage: React.FC = () => {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const canManage = user?.role === 'company' || user?.role === 'admin';

  const { data, isLoading, error } = useQuery({
    queryKey: ['interviews', page],
    queryFn: () => apiRequest<{ interviews: Interview[] }>(`/interviews?limit=20&page=${page}`),
  });

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={errorText(error)} />;
  const interviews = data?.data.interviews || [];

  return (
    <div className="stack">
      <h1>Interviews</h1>
      <Message value={message} />
      {user?.role === 'company' && <ScheduleForm onDone={(text) => setMessage({ ok: true, text })} />}
      {interviews.length === 0 ? (
        <EmptyState title="No interviews scheduled" />
      ) : (
        interviews.map((iv) => (
          <InterviewCard key={iv._id} interview={iv} canManage={canManage} onMessage={(ok, text) => setMessage({ ok, text })} />
        ))
      )}
      <Pager meta={data?.meta} onPage={setPage} />
    </div>
  );
};
