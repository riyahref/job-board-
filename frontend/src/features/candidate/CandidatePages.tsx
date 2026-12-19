import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import { ConfirmButton, Message, Pager } from '../../components/ui/Controls';
import { dateTime, errorText, words } from '../../services/format';
import { LoadingState, ErrorState, EmptyState, StatusBadge } from '../../components/ui/StateViews';
import { analysisPollInterval } from '../ai/aiApi';
import { SkillProfilePanel } from '../ai/AiComponents';
import { RecommendedJobs } from '../ai/RecommendedJobs';
import type { Application, ResumeAnalysis, ResumeItem, UserProfile } from '../../types/api';

export const CandidateDashboardPage: React.FC = () => {
  const profileQ = useQuery({
    queryKey: ['candidate-profile'],
    queryFn: () => apiRequest<{ profile: UserProfile }>('/candidates/profile'),
  });
  const appsQ = useQuery({
    queryKey: ['my-applications', 'recent'],
    queryFn: () => apiRequest<{ applications: Application[] }>('/applications/my?limit=5'),
  });

  if (profileQ.isLoading || appsQ.isLoading) return <LoadingState message="Loading candidate dashboard..." />;
  if (profileQ.error || appsQ.error) return <ErrorState message={errorText(profileQ.error || appsQ.error)} />;

  const profile = profileQ.data?.data.profile;
  const apps = appsQ.data?.data.applications || [];

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <h1>Welcome back, {profile?.name}</h1>
      <div className="grid-3">
        <div className="card">
          <h3>Saved Resumes</h3>
          <p style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>{profile?.resumes?.length || 0}</p>
          <Link to="/candidate/resumes">Manage Resumes</Link>
        </div>
        <div className="card">
          <h3>Total Applications</h3>
          <p style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>{appsQ.data?.meta?.total ?? apps.length}</p>
          <Link to="/candidate/applications">View History</Link>
        </div>
        <div className="card">
          <h3>Profile Status</h3>
          <p style={{ margin: '0.25rem 0' }}>{profile?.headline || 'Add a headline & skills'}</p>
          <Link to="/candidate/profile">Edit Profile</Link>
        </div>
      </div>

      {Boolean(profile?.resumes?.length) && <RecommendedJobs />}

      <div className="card">
        <h2>Recent Applications</h2>
        {apps.length === 0 ? (
          <EmptyState
            title="No applications yet"
            description="Browse open roles and submit your first application."
            action={<Link to="/jobs" className="btn btn-primary">Browse Jobs</Link>}
          />
        ) : (
          <div style={{ display: 'grid', gap: '0.6rem' }}>
            {apps.map((app) => (
              <div key={app._id} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
                <div>
                  <strong>{app.job?.title}</strong> — {app.company?.name}
                </div>
                <StatusBadge status={app.status} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const CandidateResumesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0); // Empties the file input.
  const [msg, setMsg] = useState('');
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['candidate-resumes'],
    queryFn: () => apiRequest<{ resumes: ResumeItem[] }>('/candidates/resumes'),
  });

  const uploadMut = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Please choose a PDF file.');
      const fd = new FormData();
      fd.append('resume', file);
      return apiRequest('/candidates/resumes', { method: 'POST', body: fd });
    },
    onSuccess: () => {
      setFile(null);
      setMsg('Resume uploaded.');
      setInputKey((k) => k + 1);
      void queryClient.invalidateQueries({ queryKey: ['candidate-profile'] });
      void queryClient.invalidateQueries({ queryKey: ['candidate-resumes'] });
    },
    onError: (err) => setMsg((err as Error).message),
  });

  const defaultMut = useMutation({
    mutationFn: (id: string) => apiRequest(`/candidates/resumes/${id}/default`, { method: 'PATCH' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['candidate-resumes'] }),
    onError: (err) => setMsg((err as Error).message),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiRequest(`/candidates/resumes/${id}`, { method: 'DELETE' }),
    onSuccess: (_res, id) => {
      // Its analysis is gone too, so stop showing it.
      setSelectedAnalysisId((current) => (current === id ? null : current));
      queryClient.removeQueries({ queryKey: ['resume-analysis', id] });
      void queryClient.invalidateQueries({ queryKey: ['candidate-resumes'] });
      void queryClient.invalidateQueries({ queryKey: ['candidate-profile'] });
    },
    onError: (err) => setMsg((err as Error).message),
  });

  const openResume = async (id: string) => {
    try {
      const res = await apiRequest<{ resumeUrl: string }>(`/candidates/resumes/${id}/download`);
      window.open(res.data.resumeUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setMsg(errorText(err));
    }
  };

  const analyzeMut = useMutation({
    mutationFn: (id: string) => apiRequest(`/ai/resumes/${id}/process`, { method: 'POST' }),
    onSuccess: (_res, id) => {
      setSelectedAnalysisId(id);
      setMsg('');
      void queryClient.invalidateQueries({ queryKey: ['resume-analysis', id] });
    },
    onError: (err) => setMsg((err as Error).message),
  });

  const analysisQ = useQuery({
    queryKey: ['resume-analysis', selectedAnalysisId],
    queryFn: () => apiRequest<{ analysis: ResumeAnalysis }>(`/ai/resumes/${selectedAnalysisId}/analysis`),
    enabled: Boolean(selectedAnalysisId),
    retry: false,
    refetchInterval: (q) =>
      analysisPollInterval(q.state.data?.data.analysis.processingStatus, q.state.dataUpdateCount),
  });

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={(error as Error).message} />;

  const resumes = data?.data.resumes || [];
  const analysis = analysisQ.data?.data.analysis;

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div className="card">
        <h1>Resume Management</h1>
        {msg && <p role="status">{msg}</p>}
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input className="input" key={inputKey} aria-label="PDF resume" style={{ maxWidth: 320 }} type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <button type="button" className="btn btn-primary" disabled={!file || uploadMut.isPending} onClick={() => uploadMut.mutate()}>
            {uploadMut.isPending ? 'Uploading...' : 'Upload PDF'}
          </button>
        </div>
      </div>

      {resumes.length === 0 ? (
        <EmptyState title="No resumes uploaded" description="Upload a PDF resume to apply quickly to jobs." />
      ) : (
        <div className="grid-2">
          {resumes.map((r) => (
            <div key={r._id} className="card">
              <strong>{r.filename}</strong> {r.isDefault && <span className="badge badge-success">Default</span>}
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Uploaded {new Date(r.uploadedAt).toLocaleDateString()}
              </p>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {!r.isDefault && (
                  <button type="button" className="btn btn-secondary" onClick={() => defaultMut.mutate(r._id)}>
                    Set Default
                  </button>
                )}
                <button type="button" className="btn btn-secondary" onClick={() => void openResume(r._id)}>Open</button>
                <button type="button" className="btn btn-secondary" onClick={() => analyzeMut.mutate(r._id)}>
                  Analyze with AI
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setSelectedAnalysisId(r._id)}>
                  View Analysis
                </button>
                <ConfirmButton label="Delete" question="Delete this resume?" confirmLabel="Yes, delete" disabled={deleteMut.isPending} onConfirm={() => deleteMut.mutate(r._id)} />
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedAnalysisId && (
        <div className="card">
          <h2>AI Resume Analysis</h2>
          {analysisQ.isLoading && <LoadingState message="Loading analysis..." />}
          {analysisQ.error && <p className="ai-muted">No analysis yet. Select "Analyze with AI" to start.</p>}
          {analysis && (
            <div style={{ display: 'grid', gap: '0.75rem' }} aria-live="polite">
              <div>Status: <StatusBadge status={analysis.processingStatus.toLowerCase()} /></div>
              {analysis.processingError && (
                <p role="alert" style={{ color: 'var(--danger)', margin: 0 }}>{analysis.processingError}</p>
              )}
              {analysis.isOutdated && <p className="ai-muted">A newer analysis method is available. Analyze again to use it.</p>}
              {analysis.processingStatus === 'COMPLETED' && (
                <>
                  <SkillProfilePanel analysis={analysis} />
                  <Link to="/candidate/career">Compare with a target role</Link>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const CandidateApplicationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const { data, isLoading, error } = useQuery({
    queryKey: ['my-applications', page],
    queryFn: () => apiRequest<{ applications: Application[] }>(`/applications/my?limit=20&page=${page}`),
  });
  const withdrawMut = useMutation({
    mutationFn: (id: string) => apiRequest(`/applications/${id}/withdraw`, { method: 'DELETE' }),
    onSuccess: () => {
      setMessage({ ok: true, text: 'Application withdrawn.' });
      void queryClient.invalidateQueries({ queryKey: ['my-applications'] });
      void queryClient.invalidateQueries({ queryKey: ['interviews'] });
      void queryClient.invalidateQueries({ queryKey: ['recommended-jobs'] });
    },
    onError: (err) => setMessage({ ok: false, text: errorText(err) }),
  });

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={errorText(error)} />;

  const apps = data?.data.applications || [];

  return (
    <div className="stack">
      <h1>My Applications</h1>
      <Message value={message} />
      {apps.length === 0 && (
        <EmptyState title="No applications yet" action={<Link to="/jobs" className="btn btn-primary">Find Jobs</Link>} />
      )}
      {apps.map((app) => (
        <article key={app._id} className="card stack" aria-label={app.job?.title}>
          <div className="ai-row">
            <div>
              <h2 style={{ margin: 0 }}>{app.job ? <Link to={`/jobs/${app.job._id}`}>{app.job.title}</Link> : 'Job no longer available'}</h2>
              <p className="ai-muted" style={{ margin: '0.25rem 0' }}>
                {app.company?.name} • Applied {new Date(app.createdAt).toLocaleDateString()}
              </p>
            </div>
            <StatusBadge status={app.status} />
          </div>
          <details>
            <summary>Timeline</summary>
            <ul>
              {(app.statusHistory || []).map((h, i) => <li key={i}>{words(h.status)} — {dateTime(h.changedAt)} {h.note ? `(${h.note})` : ''}</li>)}
            </ul>
            {app.coverLetter && <p style={{ whiteSpace: 'pre-line' }}>{app.coverLetter}</p>}
          </details>
          {app.status !== 'accepted' && (
            <div className="row">
              <ConfirmButton
                label="Withdraw"
                question="Withdraw and delete this application? Its interviews are cancelled."
                disabled={withdrawMut.isPending}
                onConfirm={() => withdrawMut.mutate(app._id)}
              />
            </div>
          )}
        </article>
      ))}
      <Pager meta={data?.meta} onPage={setPage} />
    </div>
  );
};
