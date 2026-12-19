import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest, ApiError } from '../../services/api/client';
import { useAuth } from '../../app/providers/AuthProvider';
import { LoadingState, ErrorState, EmptyState, StatusBadge } from '../../components/ui/StateViews';
import { Pager } from '../../components/ui/Controls';
import { asLink, placeText, salaryText } from '../../services/format';
import { fetchMatch } from '../ai/aiApi';
import { MatchBreakdown } from '../ai/AiComponents';
import { SmartJobSearch } from '../ai/SmartJobSearch';
import type { Job, ResumeItem } from '../../types/api';

export const JobsListPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [jobType, setJobType] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('');
  const [city, setCity] = useState('');
  const [isRemote, setIsRemote] = useState(false);
  const [page, setPage] = useState(1);
  const [smart, setSmart] = useState(false);

  const params = new URLSearchParams({ page: String(page), limit: '10' });
  if (search.trim()) params.set('search', search.trim());
  if (jobType) params.set('jobType', jobType);
  if (experienceLevel) params.set('experienceLevel', experienceLevel);
  if (city.trim()) params.set('city', city.trim());
  if (isRemote) params.set('isRemote', 'true');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['jobs', params.toString()],
    queryFn: () => apiRequest<{ jobs: Job[] }>(`/jobs?${params.toString()}`),
    enabled: !smart,
  });

  const jobs = data?.data.jobs || [];
  const meta = data?.meta;

  const modeSwitch = (
    <button type="button" className="btn btn-secondary" onClick={() => setSmart(!smart)}>
      {smart ? 'Use filters' : 'Search in your own words'}
    </button>
  );

  if (smart) {
    return (
      <div style={{ display: 'grid', gap: '1rem' }}>
        <div className="ai-row">
          <h1 style={{ margin: 0 }}>Discover Opportunities</h1>
          {modeSwitch}
        </div>
        <SmartJobSearch />
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div className="card">
        <div className="ai-row" style={{ marginBottom: '0.75rem' }}>
          <h1 style={{ margin: 0 }}>Discover Opportunities</h1>
          {modeSwitch}
        </div>
        <div className="grid-3">
          <input className="input" aria-label="Search title or skills" maxLength={200} placeholder="Search title or skills..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <input className="input" aria-label="City" maxLength={100} placeholder="City..." value={city} onChange={(e) => { setCity(e.target.value); setPage(1); }} />
          <select className="select" aria-label="Job type" value={jobType} onChange={(e) => { setJobType(e.target.value); setPage(1); }}>
            <option value="">All Job Types</option>
            <option value="full-time">Full-time</option>
            <option value="part-time">Part-time</option>
            <option value="contract">Contract</option>
            <option value="internship">Internship</option>
            <option value="remote">Remote</option>
          </select>
          <select className="select" aria-label="Experience level" value={experienceLevel} onChange={(e) => { setExperienceLevel(e.target.value); setPage(1); }}>
            <option value="">All Experience Levels</option>
            <option value="entry">Entry</option>
            <option value="mid">Mid</option>
            <option value="senior">Senior</option>
            <option value="lead">Lead</option>
            <option value="manager">Manager</option>
          </select>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input type="checkbox" checked={isRemote} onChange={(e) => { setIsRemote(e.target.checked); setPage(1); }} />
            Remote only
          </label>
        </div>
      </div>

      {isLoading && <LoadingState message="Loading jobs..." />}
      {error && <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />}
      {!isLoading && !error && jobs.length === 0 && (
        <EmptyState title="No jobs found" description="Try adjusting your search or filters." />
      )}

      <div className="grid-2">
        {jobs.map((job) => (
          <article key={job._id} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: '0.5rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
                <Link to={`/jobs/${job._id}`}>{job.title}</Link>
              </h2>
              <StatusBadge status={job.jobType} />
            </div>
            <p style={{ color: 'var(--text-muted)', margin: '0.35rem 0' }}>
              {job.company?.name || 'Company'} {job.company?.isVerified ? '• Verified' : ''}
            </p>
            <p style={{ margin: '0.35rem 0', fontSize: '0.9rem' }}>
              {[placeText(job.location), job.experienceLevel, salaryText(job.salary)].filter(Boolean).join(' • ')}
            </p>
            <Link to={`/jobs/${job._id}`} className="btn btn-secondary" style={{ marginTop: '0.5rem' }}>
              View Details
            </Link>
          </article>
        ))}
      </div>

      <Pager meta={meta} onPage={setPage} />
    </div>
  );
};

export const JobDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [coverLetter, setCoverLetter] = useState('');
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const matchMutation = useMutation({
    mutationFn: () => fetchMatch({ jobId: id, resumeId: selectedResumeId || undefined }),
  });

  const jobQuery = useQuery({
    queryKey: ['job', id],
    queryFn: () => apiRequest<{ job: Job }>(`/jobs/${id}`),
    enabled: Boolean(id),
  });

  const resumesQuery = useQuery({
    queryKey: ['candidate-resumes'],
    queryFn: () => apiRequest<{ resumes: ResumeItem[] }>('/candidates/resumes'),
    enabled: user?.role === 'candidate',
  });

  const applyMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      if (file) formData.append('resume', file);
      else if (selectedResumeId) formData.append('resumeId', selectedResumeId);
      if (coverLetter.trim()) formData.append('coverLetter', coverLetter.trim());
      return apiRequest(`/applications/job/${id}`, { method: 'POST', body: formData });
    },
    onSuccess: () => {
      setFeedback({ type: 'ok', text: 'Application submitted successfully!' });
      void queryClient.invalidateQueries({ queryKey: ['my-applications'] });
      void queryClient.invalidateQueries({ queryKey: ['recommended-jobs'] });
    },
    onError: (err) => {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to submit application.' });
    },
  });

  if (jobQuery.isLoading) return <LoadingState message="Loading job details..." />;
  if (jobQuery.error) return <ErrorState message={(jobQuery.error as Error).message} />;

  const job = jobQuery.data?.data.job;
  if (!job) return <EmptyState title="Job not found" />;

  const resumes = resumesQuery.data?.data.resumes || [];
  const isOpen = job.status === 'active' && new Date(job.applicationDeadline) > new Date();

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h1 style={{ margin: 0 }}>{job.title}</h1>
          <StatusBadge status={job.status} />
        </div>
        <p style={{ color: 'var(--text-muted)' }}>
          {asLink(job.company?.website) ? (
            <a href={job.company?.website} target="_blank" rel="noopener noreferrer">{job.company?.name}</a>
          ) : job.company?.name}
          {job.company?.isVerified && ' (verified)'} • {job.jobType} • {job.experienceLevel}
        </p>
        <p>
          {[placeText(job.location), salaryText(job.salary)].filter(Boolean).join(' • ')}
          <br />
          Last day to apply: {new Date(job.applicationDeadline).toLocaleDateString()}
        </p>
        <p style={{ whiteSpace: 'pre-line' }}>{job.description}</p>
        <h3>Requirements</h3>
        <ul>
          {job.requirements.map((req, idx) => <li key={idx}>{req}</li>)}
        </ul>
        {job.skills.length > 0 && <p>Skills: {job.skills.join(', ')}</p>}
        {!user && isOpen && (
          <Link to="/login" state={{ from: `/jobs/${job._id}` }} className="btn btn-primary">Sign in to apply</Link>
        )}
      </div>

      {user?.role === 'candidate' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h2 style={{ margin: 0 }}>AI Compatibility Estimate</h2>
            <button type="button" className="btn btn-secondary" disabled={matchMutation.isPending} onClick={() => matchMutation.mutate()}>
              {matchMutation.isPending ? 'Evaluating...' : 'Evaluate Compatibility'}
            </button>
          </div>
          <p className="ai-muted">
            Compares {selectedResumeId ? 'the resume selected below' : 'your default resume'} with this job.{' '}
            <Link to={`/candidate/career?jobId=${job._id}`}>See skill gaps</Link>
          </p>
          <div aria-live="polite">
            {matchMutation.isPending && <p style={{ margin: 0 }}>Reading your resume and comparing it...</p>}
            {matchMutation.error && (
              <p role="alert" style={{ color: 'var(--danger)', margin: 0 }}>{(matchMutation.error as Error).message}</p>
            )}
          </div>
          {matchMutation.data && !matchMutation.isPending && <MatchBreakdown match={matchMutation.data} />}
        </div>
      )}

      {user?.role === 'candidate' && !isOpen && <p className="card">This job is no longer accepting applications.</p>}

      {user?.role === 'candidate' && isOpen && (
        <div className="card">
          <h2>Apply for this Position</h2>
          {feedback && (
            <p role="alert" style={{ color: feedback.type === 'ok' ? 'var(--success)' : 'var(--danger)' }}>
              {feedback.text}
            </p>
          )}
          {applyMutation.isSuccess ? <Link to="/candidate/applications">See your applications</Link> : <form
            onSubmit={(e) => {
              e.preventDefault();
              setFeedback(null);
              applyMutation.mutate();
            }}
            style={{ display: 'grid', gap: '0.75rem' }}
          >
            {resumes.length > 0 && (
              <label>
                Select Saved Resume
                <select className="select" value={selectedResumeId} onChange={(e) => setSelectedResumeId(e.target.value)}>
                  <option value="">-- Or upload a new PDF below --</option>
                  {resumes.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.filename} {r.isDefault ? '(Default)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Upload PDF Resume (max 5MB)
              <input className="input" type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </label>
            <label>
              Cover Letter (optional)
              <textarea className="textarea" rows={4} maxLength={1000} value={coverLetter} onChange={(e) => setCoverLetter(e.target.value)} />
            </label>
            <small className="ai-muted">
              HireLens reads the resume you submit automatically and shows this employer which skills it mentions and an
              estimate of how it compares with the job. People make the decision. Withdrawing removes that analysis.
            </small>
            <button type="submit" className="btn btn-primary" disabled={applyMutation.isPending}>
              {applyMutation.isPending ? 'Submitting...' : 'Submit Application'}
            </button>
          </form>}
        </div>
      )}
    </div>
  );
};
