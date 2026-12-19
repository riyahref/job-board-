import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest, ApiError } from '../../services/api/client';
import { LoadingState, ErrorState, EmptyState, StatusBadge } from '../../components/ui/StateViews';
import { ConfirmButton, Message, Pager } from '../../components/ui/Controls';
import { asLink, dateTime, errorText, placeText, words } from '../../services/format';
import { fetchMatch } from '../ai/aiApi';
import { MatchBreakdown } from '../ai/AiComponents';
import { JobForm } from './JobForm';
import type { Application, ApplicationStatus, Company, Interview, Job, JobMatchResult } from '../../types/api';

const useMyCompany = () =>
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

const NeedsCompany: React.FC = () => (
  <div className="card" style={{ borderColor: 'var(--warning)' }}>
    <p style={{ margin: 0 }}>
      Complete your <Link to="/recruiter/company">Company Profile</Link> before posting jobs.
    </p>
  </div>
);

export const RecruiterDashboardPage: React.FC = () => {
  const companyQ = useMyCompany();
  const hasCompany = Boolean(companyQ.data);
  const jobsQ = useQuery({
    queryKey: ['my-jobs', 1],
    queryFn: () => apiRequest<{ jobs: Job[] }>('/jobs/my/posted'),
  });
  const appsQ = useQuery({
    queryKey: ['company-applications', 'pending-count'],
    queryFn: () => apiRequest<{ applications: Application[] }>('/applications/company?status=pending&limit=1'),
    enabled: hasCompany,
  });
  const interviewsQ = useQuery({
    queryKey: ['interviews', 'dashboard'],
    queryFn: () => apiRequest<{ interviews: Interview[] }>('/interviews'),
  });

  if (jobsQ.isLoading || companyQ.isLoading) return <LoadingState message="Loading recruiter dashboard..." />;
  const error = companyQ.error || jobsQ.error || appsQ.error || interviewsQ.error;
  if (error) return <ErrorState message={errorText(error)} />;

  const upcoming = (interviewsQ.data?.data.interviews || []).filter(
    (i) => (i.status === 'scheduled' || i.status === 'rescheduled') && new Date(i.scheduledAt) > new Date()
  );
  const figures = [
    ['Active Jobs', (jobsQ.data?.data.jobs || []).filter((j) => j.status === 'active').length, '/recruiter/jobs', 'See jobs'],
    ['New Applications', appsQ.data?.meta?.total ?? 0, '/recruiter/applicants?status=pending', 'Review Applicants'],
    ['Upcoming Interviews', upcoming.length, '/interviews', 'View Interviews'],
  ] as const;

  return (
    <div className="stack">
      <h1>Recruiter Dashboard</h1>
      {!hasCompany && <NeedsCompany />}
      <div className="grid-3">
        {figures.map(([label, value, to, link]) => (
          <div key={label} className="card">
            <h3>{label}</h3>
            <p style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>{value}</p>
            <Link to={to}>{link}</Link>
          </div>
        ))}
      </div>
    </div>
  );
};

const INDUSTRIES = ['Technology', 'Finance', 'Healthcare', 'Education', 'Retail', 'Manufacturing', 'Consulting', 'Media', 'Other'];
const SIZES = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'];

const CompanyForm: React.FC<{ company: Company | null }> = ({ company }) => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState({
    name: company?.name || '',
    description: company?.description || '',
    industry: company?.industry || 'Technology',
    size: company?.size || '',
    website: company?.website || '',
    city: company?.location?.city || '',
    state: company?.location?.state || '',
    country: company?.location?.country ?? 'India',
  });
  const field = (name: keyof typeof form) => ({
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm({ ...form, [name]: e.target.value }),
  });

  const save = useMutation({
    mutationFn: () => {
      const { city, state, country, size, ...rest } = form;
      const body = JSON.stringify({ ...rest, ...(size ? { size } : {}), location: { city, state, country } });
      return company
        ? apiRequest(`/companies/${company._id}`, { method: 'PATCH', body })
        : apiRequest('/companies', { method: 'POST', body });
    },
    onSuccess: () => {
      setMessage({ ok: true, text: 'Company profile saved.' });
      void qc.invalidateQueries({ queryKey: ['my-company'] });
    },
    onError: (err) => setMessage({ ok: false, text: errorText(err) }),
  });
  const remove = useMutation({
    mutationFn: () => apiRequest(`/companies/${company?._id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries();
      navigate('/recruiter/dashboard');
    },
    onError: (err) => setMessage({ ok: false, text: errorText(err) }),
  });

  return (
    <div className="stack" style={{ maxWidth: 680 }}>
      <div className="card">
        <div className="ai-row">
          <h1 style={{ marginTop: 0 }}>Company Profile</h1>
          {company && <StatusBadge status={company.isVerified ? 'approved' : company.verificationStatus || 'pending'} />}
        </div>
        {company?.verificationStatus === 'rejected' && (
          <p role="note" style={{ color: 'var(--danger)' }}>
            Verification was refused. {company.verificationReason && <>Reason: {company.verificationReason}<br /></>} Correct your profile and save it to be reviewed again.
          </p>
        )}
        {company?.isVerified && <p className="ai-muted">Changing the company name needs a new verification.</p>}
        <Message value={message} />
        <form className="stack" onSubmit={(e) => { e.preventDefault(); setMessage(null); save.mutate(); }}>
          <label>Company Name<input className="input" required minLength={2} maxLength={100} {...field('name')} /></label>
          <label>Description (min 20 chars)<textarea className="textarea" required minLength={20} maxLength={2000} rows={4} {...field('description')} /></label>
          <div className="grid-2">
            <label>Industry<select className="select" {...field('industry')}>{INDUSTRIES.map((i) => <option key={i}>{i}</option>)}</select></label>
            <label>
              Number of employees
              <select className="select" {...field('size')}>
                {!company?.size && <option value="">Not given</option>}
                {SIZES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <label>Website<input className="input" {...field('website')} /></label>
          <div className="grid-3">
            <label>City<input className="input" maxLength={100} {...field('city')} /></label>
            <label>State<input className="input" maxLength={100} {...field('state')} /></label>
            <label>Country<input className="input" maxLength={100} {...field('country')} /></label>
          </div>
          <button type="submit" className="btn btn-primary" disabled={save.isPending}>
            {save.isPending ? 'Saving...' : company ? 'Update Company' : 'Create Company'}
          </button>
        </form>
      </div>
      {company && (
        <section className="card" style={{ borderColor: 'var(--danger)' }}>
          <h2 style={{ marginTop: 0 }}>Delete company</h2>
          <p>This closes all jobs and ends your access to their applicants.</p>
          <ConfirmButton label="Delete company" question="Delete this company and close its jobs?" disabled={remove.isPending} onConfirm={() => remove.mutate()} />
        </section>
      )}
    </div>
  );
};

export const RecruiterCompanyPage: React.FC = () => {
  const { data, isLoading, error } = useMyCompany();
  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={errorText(error)} />;
  return <CompanyForm company={data ?? null} />;
};

export const RecruiterJobsPage: React.FC = () => {
  const qc = useQueryClient();
  const companyQ = useMyCompany();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0); // A new key empties the form after a job is created.
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const { data, isLoading, error } = useQuery({
    queryKey: ['my-jobs', page],
    queryFn: () => apiRequest<{ jobs: Job[] }>(`/jobs/my/posted?limit=20&page=${page}`),
  });

  const change = useMutation({
    mutationFn: ({ id, status }: { id: string; status?: string }) =>
      status
        ? apiRequest(`/jobs/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
        : apiRequest(`/jobs/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setMessage(null);
      void qc.invalidateQueries({ queryKey: ['my-jobs'] });
    },
    onError: (err) => setMessage({ ok: false, text: errorText(err) }),
  });

  if (isLoading || companyQ.isLoading) return <LoadingState />;
  if (error || companyQ.error) return <ErrorState message={errorText(error || companyQ.error)} />;

  const jobs = data?.data.jobs || [];

  return (
    <div className="stack">
      {companyQ.data ? (
        <div className="card">
          <h1 style={{ marginTop: 0 }}>Post a New Job</h1>
          <Message value={message} />
          <JobForm key={formKey} onDone={(text) => { setFormKey((k) => k + 1); setMessage({ ok: true, text }); }} />
        </div>
      ) : (
        <><NeedsCompany /><Message value={message} /></>
      )}

      {jobs.length === 0 && <EmptyState title="No jobs posted yet" />}
      {jobs.map((job) => (
        <article key={job._id} className="card stack" aria-label={job.title}>
          <div className="ai-row">
            <div>
              <strong>{job.title}</strong> • {job.totalApplications} applicants
              <p className="ai-muted" style={{ margin: '0.25rem 0' }}>
                {placeText(job.location)} • Last day to apply: {new Date(job.applicationDeadline).toLocaleDateString()}
              </p>
              {job.isModerated && (
                <p style={{ color: 'var(--danger)', margin: 0 }}>
                  Taken offline by an administrator: {job.moderationReason}
                </p>
              )}
            </div>
            <StatusBadge status={job.status} />
          </div>
          {editing === job._id ? (
            <JobForm job={job} onCancel={() => setEditing(null)} onDone={(text) => { setEditing(null); setMessage({ ok: true, text }); }} />
          ) : (
            companyQ.data && (
              <div className="row">
                <button type="button" className="btn btn-secondary" onClick={() => setEditing(job._id)}>Edit</button>
                {job.status !== 'active' && !job.isModerated && (
                  <button type="button" className="btn btn-secondary" disabled={change.isPending} onClick={() => change.mutate({ id: job._id, status: 'active' })}>
                    {job.status === 'draft' ? 'Publish' : 'Activate'}
                  </button>
                )}
                {job.status === 'active' && (
                  <button type="button" className="btn btn-secondary" disabled={change.isPending} onClick={() => change.mutate({ id: job._id, status: 'paused' })}>
                    Pause
                  </button>
                )}
                {(job.status === 'active' || job.status === 'paused') && (
                  <button type="button" className="btn btn-danger" disabled={change.isPending} onClick={() => change.mutate({ id: job._id, status: 'closed' })}>
                    Close
                  </button>
                )}
                {job.totalApplications > 0 ? (
                  <Link className="btn btn-secondary" to={`/recruiter/applicants?jobId=${job._id}`}>See applicants</Link>
                ) : (
                  <ConfirmButton label="Delete" question="Delete this job?" disabled={change.isPending} onConfirm={() => change.mutate({ id: job._id })} />
                )}
              </div>
            )
          )}
        </article>
      ))}
      <Pager meta={data?.meta} onPage={setPage} />
    </div>
  );
};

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

const ApplicantDetails: React.FC<{ id: string }> = ({ id }) => {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const { data, isLoading, error } = useQuery({
    queryKey: ['application', id],
    queryFn: () => apiRequest<{ application: Application }>(`/applications/${id}`),
  });
  const noteMut = useMutation({
    mutationFn: () => apiRequest(`/applications/${id}/notes`, { method: 'POST', body: JSON.stringify({ text: note }) }),
    onSuccess: () => {
      setNote('');
      void qc.invalidateQueries({ queryKey: ['application', id] });
    },
  });
  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState message={errorText(error)} />;

  const { candidate, coverLetter, notes = [], statusHistory = [] } = data.data.application;
  const links = Object.entries(candidate?.links || {}).filter(([, url]) => asLink(url));
  return (
    <div className="ai-panel">
      {candidate && (
        <section>
          <h3 style={{ margin: 0 }}>{candidate.headline || 'Candidate'}</h3>
          <p style={{ margin: 0 }}>{[candidate.email, candidate.phone, candidate.location?.city && placeText(candidate.location)].filter(Boolean).join(' • ')}</p>
          {candidate.bio && <p>{candidate.bio}</p>}
          {Boolean(candidate.skills?.length) && <p>Skills: {candidate.skills?.join(', ')}</p>}
          {candidate.experience?.map((x, i) => <div key={i}>{x.title}, {x.company}{x.isCurrent ? ' (current)' : ''}</div>)}
          {candidate.education?.map((x, i) => <div key={i}>{x.degree}, {x.institution}</div>)}
          <div className="row">{links.map(([name, url]) => <a key={name} href={url} target="_blank" rel="noopener noreferrer">{name}</a>)}</div>
        </section>
      )}
      <section>
        <h3 style={{ margin: 0 }}>Cover letter</h3>
        <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{coverLetter || 'None.'}</p>
      </section>
      <section>
        <h3 style={{ margin: 0 }}>History</h3>
        <ul>{statusHistory.map((h, i) => <li key={i}>{words(h.status)} — {dateTime(h.changedAt)}</li>)}</ul>
      </section>
      <section>
        <h3 style={{ margin: 0 }}>Private notes</h3>
        <ul>{notes.map((n, i) => <li key={n._id || i}>{n.text} <small className="ai-muted">{dateTime(n.createdAt)}</small></li>)}</ul>
        {noteMut.error && <Message value={{ ok: false, text: errorText(noteMut.error) }} />}
        <form className="row" onSubmit={(e) => { e.preventDefault(); noteMut.mutate(); }}>
          <input className="input" style={{ flex: '1 1 200px' }} required maxLength={1000} aria-label="New note" placeholder="Add private recruiter note..." value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={noteMut.isPending}>Save Note</button>
        </form>
      </section>
    </div>
  );
};

const ApplicantCard: React.FC<{ application: Application }> = ({ application: app }) => {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [match, setMatch] = useState<JobMatchResult | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const fail = (err: unknown) => setMessage({ ok: false, text: errorText(err) });

  const statusMut = useMutation({
    mutationFn: (status: ApplicationStatus) =>
      apiRequest(`/applications/${app._id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: (_res, status) => {
      setMessage({ ok: true, text: `Marked as ${words(status)}. The candidate has been notified.` });
      void qc.invalidateQueries({ queryKey: ['company-applications'] });
      void qc.invalidateQueries({ queryKey: ['application', app._id] });
    },
    onError: fail,
  });
  const matchMut = useMutation({ mutationFn: () => fetchMatch({ applicationId: app._id }), onSuccess: setMatch, onError: fail });
  const openResume = async () => {
    try {
      const res = await apiRequest<{ resumeUrl: string }>(`/applications/${app._id}/resume`);
      window.open(res.data.resumeUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      fail(err);
    }
  };
  const next = NEXT_STATUS[app.status];

  return (
    <article className="card stack" aria-label={`${app.candidate?.name}, ${app.job?.title}`}>
      <div className="ai-row">
        <div style={{ overflowWrap: 'anywhere' }}>
          <strong>{app.candidate?.name || 'Deactivated account'}</strong> ({app.candidate?.email}) — {app.job?.title}
          <div className="ai-muted">Applied {new Date(app.createdAt).toLocaleDateString()}</div>
        </div>
        <StatusBadge status={app.status} />
      </div>
      <Message value={message} />
      <div className="row">
        <button type="button" className="btn btn-secondary" onClick={() => void openResume()}>View Authorized Resume</button>
        <button type="button" className="btn btn-secondary" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide details' : 'Details and notes'}</button>
        <button type="button" className="btn btn-secondary" disabled={matchMut.isPending} onClick={() => { setMessage(null); matchMut.mutate(); }}>
          {matchMut.isPending ? 'Evaluating...' : 'AI Compatibility'}
        </button>
        {next.length > 0 && <Link className="btn btn-secondary" to={`/interviews?applicationId=${app._id}`}>Schedule interview</Link>}
        {next.map((status) =>
          status === 'accepted' || status === 'rejected' ? (
            // Final, and the candidate is told at once.
            <ConfirmButton key={status} label={`Mark ${status}`} danger={status === 'rejected'} question={`Mark as ${status}? This is final.`} disabled={statusMut.isPending} onConfirm={() => statusMut.mutate(status)} />
          ) : (
            <button key={status} type="button" className="btn btn-secondary" disabled={statusMut.isPending} onClick={() => statusMut.mutate(status)}>
              Mark {status}
            </button>
          )
        )}
      </div>
      {match && <MatchBreakdown match={match} />}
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
  const { data, isLoading, error } = useQuery({
    queryKey: ['company-applications', query],
    queryFn: () => apiRequest<{ applications: Application[] }>(`/applications/company?${query}`),
  });
  const jobsQ = useQuery({
    queryKey: ['my-jobs', 'names'],
    queryFn: () => apiRequest<{ jobs: Job[] }>('/jobs/my/posted'),
  });

  const apps = data?.data.applications || [];
  return (
    <div className="stack">
      <h1>Applicants</h1>
      <div className="row">
        <select className="select" style={{ maxWidth: 280 }} aria-label="Job" value={jobId} onChange={(e) => set({ jobId: e.target.value })}>
          <option value="">All Jobs</option>
          {(jobsQ.data?.data.jobs || []).map((j) => <option key={j._id} value={j._id}>{j.title}</option>)}
        </select>
        <select className="select" style={{ maxWidth: 220 }} aria-label="Status" value={status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">All Statuses</option>
          {(['pending', 'reviewed', 'shortlisted', 'interview_scheduled', 'accepted', 'rejected'] as const).map((s) => (
            <option key={s} value={s}>{words(s)}</option>
          ))}
        </select>
      </div>
      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorText(error)} />}
      {data && apps.length === 0 && <EmptyState title="No applicants found" />}
      {apps.map((app) => <ApplicantCard key={app._id} application={app} />)}
      <Pager meta={data?.meta} onPage={(p) => set({ page: String(p) })} />
    </div>
  );
};
