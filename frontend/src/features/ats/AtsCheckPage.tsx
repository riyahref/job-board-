import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Icon } from '../../components/ui/Icon';
import { Message } from '../../components/ui/Controls';
import { PageHeader, Segments } from '../../components/ui/Page';
import { PdfDropzone, pdfProblem } from '../../components/ui/PdfDropzone';
import { LoadingState } from '../../components/ui/StateViews';
import { errorText } from '../../services/format';
import { rolesQuery } from '../ai/ModelAdvice';
import { useResumes } from '../candidate/useResumeAnalysis';
import { AtsAdvicePanel } from './AtsAdvicePanel';
import { AtsReportView } from './AtsReportView';
import { checkResume } from './atsApi';

const MIN_TEXT = 40;
const MAX_TEXT = 15000;

/** A resume beside any job description: a score by fixed rules, what to change, and advice by a language model on request. */
export const AtsCheckPage: React.FC = () => {
  const given = (useLocation().state || {}) as { jobTitle?: string; jobDescription?: string };
  const [jobTitle, setJobTitle] = useState(given.jobTitle || '');
  const [jobDescription, setJobDescription] = useState((given.jobDescription || '').slice(0, MAX_TEXT));
  const [source, setSource] = useState<string | null>(null);
  const [chosenId, setChosenId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const results = useRef<HTMLDivElement>(null);

  const resumesQ = useResumes();
  const resumes = resumesQ.data?.data.resumes || [];
  const from = source || (resumes.length > 0 ? 'saved' : 'upload');
  const resumeId = chosenId || (resumes.find((r) => r.isDefault) || resumes[0])?._id || '';
  useQuery(rolesQuery); // Also wakes the AI service while the person is still pasting.

  const check = useMutation({ mutationFn: checkResume });
  const problem = from === 'upload' ? pdfProblem(file) : '';
  const length = jobDescription.trim().length;
  const isReady = length >= MIN_TEXT && !problem && Boolean(from === 'upload' ? file : resumeId);
  useEffect(() => {
    if (check.data) results.current?.scrollIntoView?.({ block: 'start', behavior: 'auto' });
  }, [check.data]);

  return (
    <>
      <PageHeader title="ATS check" guide="ats" description="Paste any job description and see how your resume would come through the software that reads it first." />
      <div className="stack">
        <form
          className="card ats-form"
          onSubmit={(e) => {
            e.preventDefault();
            check.mutate({ jobTitle, jobDescription, resumeId, file: from === 'upload' ? file : null });
          }}
        >
          <div className="stack">
            <label>
              Job title (optional)
              <input className="input" maxLength={200} placeholder="Backend Engineer" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
            </label>
            <div>
              <label>
                Job description
                <textarea
                  className="textarea" rows={11} maxLength={MAX_TEXT} required aria-describedby="job-text-hint"
                  placeholder="Paste the whole text from any job site, with the part that lists what they ask for."
                  value={jobDescription} onChange={(e) => setJobDescription(e.target.value)}
                />
              </label>
              <span className="hint" id="job-text-hint">
                {length > 0 && length < MIN_TEXT ? 'A few lines are needed at least.' : `${length.toLocaleString()} of ${MAX_TEXT.toLocaleString()} characters`}
              </span>
            </div>
          </div>
          <div className="stack">
            {resumes.length > 0 && (
              <div><Segments label="Resume to check" value={from} onChange={setSource} options={[['saved', 'Saved resume'], ['upload', 'Upload a PDF']]} /></div>
            )}
            {from === 'saved' ? (
              <label>
                Resume
                <select className="select" value={resumeId} onChange={(e) => setChosenId(e.target.value)}>
                  {resumes.map((r) => <option key={r._id} value={r._id}>{r.filename}{r.isDefault ? ' (default)' : ''}</option>)}
                </select>
              </label>
            ) : <PdfDropzone file={file} onChoose={setFile} />}
            {problem && <Message value={{ ok: false, text: problem }} />}
            <button type="submit" className="btn btn-primary" disabled={!isReady || check.isPending}>
              <Icon name="spark" size={16} />{check.isPending ? 'Checking...' : 'Check my resume'}
            </button>
            <p className="muted small">An uploaded file and the job text are used for this check only. Neither is saved.</p>
          </div>
        </form>

        <div ref={results} className="stack ats-results" aria-live="polite">
          {check.isPending && <LoadingState message="Reading your resume beside the job..." />}
          {check.error && <Message value={{ ok: false, text: errorText(check.error) }} />}
          {check.data && !check.isPending && check.variables && (
            <AtsReportView report={check.data}>
              {(check.data.status === 'scored' || check.data.keywords.length === 0) && <AtsAdvicePanel key={check.submittedAt} input={check.variables} />}
            </AtsReportView>
          )}
        </div>
      </div>
    </>
  );
};
