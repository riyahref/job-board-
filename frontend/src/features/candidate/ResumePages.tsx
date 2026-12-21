import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ConfirmButton, Message } from '../../components/ui/Controls';
import { Icon } from '../../components/ui/Icon';
import { Card, Note, PageHeader } from '../../components/ui/Page';
import { EmptyState, ErrorState, LoadingState, StatusBadge } from '../../components/ui/StateViews';
import { toast } from '../../components/ui/Toasts';
import { apiRequest } from '../../services/api/client';
import { errorText, fileSize, shortDate } from '../../services/format';
import type { ResumeAnalysis } from '../../types/api';
import { SkillProfilePanel } from '../ai/AiComponents';
import { skillSummary, useAnalyze, useResumeAnalysis, useResumes } from './useResumeAnalysis';

const MAX_FILE = 5 * 1024 * 1024;

const fileProblem = (file: File | null) => {
  if (!file) return '';
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return 'Only PDF files can be uploaded.';
  return file.size > MAX_FILE ? 'This file is larger than 5 MB.' : '';
};

const UploadCard: React.FC<{ hasResumes: boolean }> = ({ hasResumes }) => {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0); // A new key empties the file input.
  const [isOver, setIsOver] = useState(false);
  const problem = fileProblem(file);

  const upload = useMutation({
    mutationFn: async () => {
      const body = new FormData();
      body.append('resume', file as File);
      return apiRequest('/candidates/resumes', { method: 'POST', body });
    },
    onSuccess: () => {
      setFile(null);
      setInputKey((k) => k + 1);
      toast('Resume uploaded.');
      void queryClient.invalidateQueries({ queryKey: ['candidate-profile'] });
      void queryClient.invalidateQueries({ queryKey: ['candidate-resumes'] });
    },
  });
  const choose = (next: File | null) => {
    upload.reset();
    setFile(next);
  };

  return (
    <Card title={hasResumes ? 'Add another version' : 'Add your first one'}>
      <div className="stack">
        {/* The label makes the whole area open the file picker. The input itself takes the keyboard focus. */}
        <label
          className={`dropzone ${isOver ? 'is-over' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setIsOver(true); }}
          onDragLeave={() => setIsOver(false)}
          onDrop={(e) => { e.preventDefault(); setIsOver(false); choose(e.dataTransfer.files[0] || null); }}
        >
          <Icon name="upload" size={22} />
          <span className="wrap-anywhere">{file ? file.name : 'Choose a file or drop it here'}</span>
          <span className="muted small">{file ? fileSize(file.size) : 'PDF, up to 5 MB'}</span>
          <input
            key={inputKey} className="sr-only" type="file" aria-label="PDF resume" accept="application/pdf"
            onChange={(e) => choose(e.target.files?.[0] || null)}
          />
        </label>
        {(problem || upload.error) && <Message value={{ ok: false, text: problem || errorText(upload.error) }} />}
        <div className="row">
          <button type="button" className="btn btn-primary" disabled={!file || Boolean(problem) || upload.isPending} onClick={() => upload.mutate()}>
            {upload.isPending ? 'Uploading...' : 'Upload PDF'}
          </button>
          {file && !upload.isPending && (
            <button type="button" className="btn btn-quiet" onClick={() => { choose(null); setInputKey((k) => k + 1); }}>Clear</button>
          )}
        </div>
        {hasResumes && (
          <p className="muted small">
            To replace a resume, upload the new one and delete the old one. Applications you already sent keep the file you sent with them.
          </p>
        )}
      </div>
    </Card>
  );
};

/** Where an analysis stands: not made, being made, failed or ready. */
const AnalysisState: React.FC<{
  query: ReturnType<typeof useResumeAnalysis>;
  children: (analysis: ResumeAnalysis) => React.ReactNode;
}> = ({ query, children }) => {
  const { data: analysis, isLoading, error, refetch, isFetching } = query;
  if (isLoading) return <LoadingState message="Loading analysis..." />;
  if (error) return <ErrorState message={errorText(error)} onRetry={() => void refetch()} />;
  if (!analysis) return <p className="ui">HireLens has not read this resume yet. Analyze it to start.</p>;
  const { processingStatus: status, processingError } = analysis;
  if (status === 'COMPLETED') {
    return (
      <div className="stack">
        {analysis.isOutdated && <Note>A newer analysis method is available. Analyze again to use it.</Note>}
        {children(analysis)}
      </div>
    );
  }
  if (status === 'FAILED' || status === 'CANCELLED') {
    return (
      <div className="stack">
        <div><StatusBadge status={status.toLowerCase()} /></div>
        <Message value={{ ok: false, text: processingError || 'The analysis did not finish.' }} />
        <p className="muted ui">
          Check that the PDF opens and contains text, not only a picture of it. Then analyze it again, or upload another file.
        </p>
      </div>
    );
  }
  return (
    <div className="stack">
      <div><StatusBadge status={status.toLowerCase()} /></div>
      <p className="ui" role="status">Reading your resume. This usually takes a few seconds, and you can leave this page.</p>
      <div><button type="button" className="btn btn-secondary" disabled={isFetching} onClick={() => void refetch()}>Check now</button></div>
    </div>
  );
};

export const ResumePage: React.FC = () => {
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const resumesQ = useResumes();
  const resumes = resumesQ.data?.data.resumes || [];
  const analysisQ = useResumeAnalysis(selected);
  const fail = (err: unknown) => setProblem(errorText(err));

  const refresh = () => {
    setProblem('');
    ['candidate-resumes', 'candidate-profile', 'recommended-jobs', 'career-gap'].forEach(
      (key) => void queryClient.invalidateQueries({ queryKey: [key] })
    );
  };
  const makeDefault = useMutation({
    mutationFn: (id: string) => apiRequest(`/candidates/resumes/${id}/default`, { method: 'PATCH' }),
    onSuccess: refresh,
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiRequest(`/candidates/resumes/${id}`, { method: 'DELETE' }),
    onSuccess: (_res, id) => {
      // Its analysis is gone too, so stop showing it.
      setSelected((current) => (current === id ? null : current));
      queryClient.removeQueries({ queryKey: ['resume-analysis', id] });
      refresh();
      toast('Resume deleted.');
    },
    onError: fail,
  });
  const analyze = useAnalyze((id) => setSelected(id));
  const open = async (id: string) => {
    try {
      const res = await apiRequest<{ resumeUrl: string }>(`/candidates/resumes/${id}/download`);
      setProblem('');
      window.open(res.data.resumeUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      fail(err);
    }
  };
  const chosen = resumes.find((r) => r._id === selected);

  return (
    <>
      <PageHeader title="Resumes" description="These files are private. Employers you apply to can open the one you send. Links to them expire after a few minutes." />
      <div className="stack">
        {(problem || analyze.error) && <Message value={{ ok: false, text: problem || errorText(analyze.error) }} />}
        <div className="split">
          <div className="stack">
            {resumesQ.isLoading && <LoadingState />}
            {resumesQ.error && <ErrorState message={errorText(resumesQ.error)} onRetry={() => void resumesQ.refetch()} />}
            {resumesQ.data && resumes.length === 0 && (
              <EmptyState title="No resumes uploaded" description="Add a PDF to apply quickly and to see which skills it shows." />
            )}
            {resumes.map((r) => (
              <article key={r._id} className="card stack" aria-label={r.filename}>
                <div className="ai-row">
                  <div>
                    <h2 className="record-title">{r.filename}</h2>
                    <p className="muted ui">Uploaded {shortDate(r.uploadedAt)}{r.size ? ` · ${fileSize(r.size)}` : ''}</p>
                  </div>
                  {r.isDefault && <span className="badge badge-success">Default</span>}
                </div>
                <div className="row">
                  <button type="button" className="btn btn-secondary" disabled={analyze.isPending} onClick={() => { setProblem(''); analyze.mutate(r._id); }}>
                    Analyze with AI
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => void open(r._id)}>Open</button>
                  <button type="button" className="btn btn-secondary" onClick={() => setSelected(r._id)}>View analysis</button>
                  {!r.isDefault && (
                    <button type="button" className="btn btn-secondary" disabled={makeDefault.isPending} onClick={() => makeDefault.mutate(r._id)}>
                      Make default
                    </button>
                  )}
                  <ConfirmButton
                    label="Delete" question="Delete this resume and its analysis?" confirmLabel="Yes, delete"
                    disabled={remove.isPending} onConfirm={() => remove.mutate(r._id)}
                  />
                </div>
              </article>
            ))}
            {chosen && (
              <Card
                title={`Analysis of ${chosen.filename}`}
                action={analysisQ.data?.processingStatus === 'COMPLETED' && (
                  <Link to={`/candidate/resume/analysis?resumeId=${chosen._id}`}>Full analysis</Link>
                )}
              >
                <AnalysisState query={analysisQ}>{(analysis) => <SkillProfilePanel analysis={analysis} />}</AnalysisState>
              </Card>
            )}
          </div>
          <UploadCard hasResumes={resumes.length > 0} />
        </div>
      </div>
    </>
  );
};

/** What could make this resume clearer, worked out from the analysis alone. */
function suggestions(analysis: ResumeAnalysis) {
  const { shown, listed } = skillSummary(analysis);
  const { experience = [], projects = [], summary } = analysis.extractedData || {};
  const list: string[] = [];
  if (listed.length > 0) {
    const names = listed.slice(0, 5).map((s) => s.name).join(', ');
    list.push(`Add a line about where you used ${names}. The resume names these skills, but nothing in it shows them in use.`);
  }
  if (experience.length === 0) list.push('No work experience was recognized. If you have some, put it under a heading such as “Experience”.');
  if (experience.some((x) => !x.duration)) list.push('Write the months and years of each position. Without them, your years of experience cannot be counted.');
  if (projects.length === 0 && shown.length < 5) list.push('Describe a project and the tools you used in it. It counts as an example of those skills.');
  if (!summary) list.push('A short summary at the top helps a reader, although it does not change your estimates.');
  return list;
}

const AnalysisDetails: React.FC<{ analysis: ResumeAnalysis }> = ({ analysis }) => {
  const { experience = [], projects = [] } = analysis.extractedData || {};
  const tips = suggestions(analysis);
  return (
    <div className="split">
      <div className="stack">
        <Card title="Skills found"><SkillProfilePanel analysis={analysis} /></Card>
        <Card title="Experience found">
          {experience.length === 0 ? <p className="muted ui">No positions were recognized.</p> : (
            <ul className="list">
              {experience.map((x, i) => {
                // The parser also keeps the heading and the dates among the lines.
                const lines = (x.description || []).filter((text) => ![x.title, x.company, x.duration].includes(text));
                return (
                  <li key={i}>
                    <h3 className="record-title">{x.title || 'Title not recognized'}</h3>
                    <p className="muted ui">{[x.company, x.duration].filter(Boolean).join(' · ')}</p>
                    {lines.length > 0 && <ul className="bullets ui gap-above">{lines.map((text, j) => <li key={j}>{text}</li>)}</ul>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card title="Projects found">
          {projects.length === 0 ? <p className="muted ui">No projects were recognized.</p> : (
            <ul className="list">
              {projects.map((p, i) => (
                <li key={i}>
                  <h3 className="record-title">{p.name || 'Project'}</h3>
                  {p.description && <p className="ui">{p.description}</p>}
                  {Boolean(p.technologies?.length) && <p className="muted ui">{p.technologies?.join(', ')}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="stack">
        <Card title="What could be clearer">
          <div className="stack">
            {tips.length === 0
              ? <p className="ui">Nothing stands out. Every skill found has an example.</p>
              : <ul className="bullets ui">{tips.map((t) => <li key={t}>{t}</li>)}</ul>}
            <p className="muted small">Worked out from what was found in the text. Only write what is true of you.</p>
          </div>
        </Card>
        <Card title="Use it">
          <div className="stack ui">
            <p><Link to="/candidate/career">Compare with a target role</Link></p>
            <p><Link to="/candidate/jobs">Find a job to compare with</Link></p>
          </div>
        </Card>
      </div>
    </div>
  );
};

export const ResumeAnalysisPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const resumesQ = useResumes();
  const resumes = resumesQ.data?.data.resumes || [];
  const resume = resumes.find((r) => r._id === params.get('resumeId')) || resumes.find((r) => r.isDefault) || resumes[0];
  const analysisQ = useResumeAnalysis(resume?._id);
  const analyze = useAnalyze();

  return (
    <>
      <PageHeader
        title="Resume analysis"
        description="What HireLens read in your resume, with the line each skill came from."
        back={{ to: '/candidate/resume', label: 'All resumes' }}
        actions={resume && (
          <button type="button" className="btn btn-secondary" disabled={analyze.isPending} onClick={() => analyze.mutate(resume._id)}>
            {analysisQ.data ? 'Analyze again' : 'Analyze with AI'}
          </button>
        )}
      />
      <div className="stack">
        {resumes.length > 1 && resume && (
          <label className="measure-sm">
            Resume
            <select className="select" value={resume._id} onChange={(e) => setParams({ resumeId: e.target.value }, { replace: true })}>
              {resumes.map((r) => <option key={r._id} value={r._id}>{r.filename}{r.isDefault ? ' (Default)' : ''}</option>)}
            </select>
          </label>
        )}
        {analyze.error && <Message value={{ ok: false, text: errorText(analyze.error) }} />}
        {resumesQ.isLoading && <LoadingState />}
        {resumesQ.error && <ErrorState message={errorText(resumesQ.error)} onRetry={() => void resumesQ.refetch()} />}
        {resumesQ.data && !resume && (
          <EmptyState title="No resume to analyze" description="Upload a PDF first." action={<Link to="/candidate/resume" className="btn btn-primary">Upload a resume</Link>} />
        )}
        {resume && <AnalysisState query={analysisQ}>{(analysis) => <AnalysisDetails analysis={analysis} />}</AnalysisState>}
      </div>
    </>
  );
};
