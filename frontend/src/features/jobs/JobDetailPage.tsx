import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Icon } from '../../components/ui/Icon';
import { useAuth } from '../../app/providers/AuthProvider';
import { jobsBase } from '../../app/router/paths';
import { Message } from '../../components/ui/Controls';
import { Card, Note, PageHeader } from '../../components/ui/Page';
import { EmptyState, ErrorState, LoadingState, StatusBadge } from '../../components/ui/StateViews';
import { apiRequest, ApiError } from '../../services/api/client';
import { asLink, errorText, placeText, salaryText, sentence, shortDate } from '../../services/format';
import type { Application, Job, ResumeItem } from '../../types/api';
import { fetchMatch } from '../ai/aiApi';
import { MatchBreakdown } from '../ai/AiComponents';
import { ModelAdvice, askFitExplanation } from '../ai/ModelAdvice';
import { RequirementsRead } from '../ai/RequirementsRead';
import { levelText, SaveJobButton } from './JobCard';

const MAX_FILE = 5 * 1024 * 1024;

const ApplyForm: React.FC<{
  job: Job;
  resumes: ResumeItem[];
  resumeId: string;
  onResume: (id: string) => void;
  onApplied: () => void;
}> = ({ job, resumes, resumeId, onResume, onApplied }) => {
  const queryClient = useQueryClient();
  const isDemo = Boolean(useAuth().user?.isDemo);
  const [coverLetter, setCoverLetter] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const tooLarge = Boolean(file && file.size > MAX_FILE);

  const applyMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      if (file) formData.append('resume', file);
      else if (resumeId) formData.append('resumeId', resumeId);
      if (coverLetter.trim()) formData.append('coverLetter', coverLetter.trim());
      return apiRequest(`/applications/job/${job._id}`, { method: 'POST', body: formData });
    },
    onSuccess: () => {
      onApplied();
      void queryClient.invalidateQueries({ queryKey: ['my-applications'] });
      void queryClient.invalidateQueries({ queryKey: ['recommended-jobs'] });
    },
  });

  if (applyMutation.isSuccess) {
    return (
      <div className="stack">
        <Note tone="good" role="status">Application submitted successfully!</Note>
        <div><Link className="btn btn-secondary" to="/candidate/applications">See what happens next</Link></div>
      </div>
    );
  }
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); applyMutation.mutate(); }}>
      {applyMutation.error && <Message value={{ ok: false, text: errorText(applyMutation.error) }} />}
      {resumes.length > 0 && (
        <label>
          Select Saved Resume
          <select className="select" value={resumeId} disabled={Boolean(file)} onChange={(e) => onResume(e.target.value)}>
            {!isDemo && <option value="">Upload a new PDF instead</option>}
            {resumes.map((r) => (
              <option key={r._id} value={r._id}>
                {r.filename} {r.isDefault ? '(Default)' : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {!resumeId && !isDemo && (
        <label>
          Upload PDF Resume (max 5MB)
          <input className="input" type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
      )}
      {tooLarge && <Message value={{ ok: false, text: 'This file is larger than 5 MB.' }} />}
      {isDemo ? (
        <p className="muted small">Your own files and a cover letter are left out here, because everyone shares the demo account.</p>
      ) : (
        <label>
          Cover Letter (optional)
          <textarea className="textarea" rows={4} maxLength={1000} value={coverLetter} onChange={(e) => setCoverLetter(e.target.value)} />
        </label>
      )}
      <p className="muted small">
        HireLens reads the resume you submit automatically and shows this employer which skills it mentions and an
        estimate of how it compares with the job. People make the decision. Withdrawing removes that analysis.
      </p>
      <button type="submit" className="btn btn-primary" disabled={applyMutation.isPending || tooLarge || !(file || resumeId)}>
        <Icon name="arrow" size={16} />{applyMutation.isPending ? 'Submitting...' : 'Submit Application'}
      </button>
    </form>
  );
};

const JobDetail: React.FC<{ id: string }> = ({ id }) => {
  const { user } = useAuth();
  const isCandidate = user?.role === 'candidate';
  const [chosenResumeId, setChosenResumeId] = useState<string | null>(null); // '' to upload a new file
  const [justApplied, setJustApplied] = useState(false);
  const jobQuery = useQuery({
    queryKey: ['job', id],
    queryFn: () => apiRequest<{ job: Job }>(`/jobs/${id}`),
    retry: (count, err) => count < 1 && !(err instanceof ApiError && err.status < 500),
  });
  const resumesQuery = useQuery({
    queryKey: ['candidate-resumes'],
    queryFn: () => apiRequest<{ resumes: ResumeItem[] }>('/candidates/resumes'),
    enabled: isCandidate,
  });
  const appliedQuery = useQuery({
    queryKey: ['my-applications', 'all'],
    queryFn: () => apiRequest<{ applications: Application[] }>('/applications/my?limit=100'),
    enabled: isCandidate,
  });
  const resumes = resumesQuery.data?.data.resumes || [];
  const defaultResume = resumes.find((r) => r.isDefault) || resumes[0];
  const selectedResumeId = chosenResumeId ?? defaultResume?._id ?? '';
  const compared = resumes.find((r) => r._id === selectedResumeId) || defaultResume;
  const matchMutation = useMutation({
    mutationFn: () => fetchMatch({ jobId: id, resumeId: compared?._id }),
  });

  const back = { to: jobsBase(user?.role), label: 'All jobs' };
  if (jobQuery.isLoading) return <LoadingState message="Loading job details..." />;
  if (jobQuery.error instanceof ApiError && [400, 404].includes(jobQuery.error.status)) {
    return <EmptyState isPage title="This job is no longer here" description="It may have been removed by the company." action={<Link to={back.to} className="btn btn-primary"><Icon name="search" size={16} />See open jobs</Link>} />;
  }
  if (jobQuery.error || !jobQuery.data) return <ErrorState message={errorText(jobQuery.error)} onRetry={() => void jobQuery.refetch()} />;

  const job = jobQuery.data.data.job;
  const isOpen = job.status === 'active' && new Date(job.applicationDeadline) > new Date();
  // The demo account and real people are kept apart: the API refuses these applications too.
  const isOtherSide = isCandidate && Boolean(job.company?.isDemo) !== Boolean(user?.isDemo);
  const application = appliedQuery.data?.data.applications.find((a) => a.job?._id === job._id);
  const salary = salaryText(job.salary);

  return (
    <>
      <PageHeader
        title={job.title}
        description={<>{job.company?.name} {job.company?.isDemo ? <span className="badge">Sample job</span> : job.company?.isVerified && <span className="badge badge-info">Verified company</span>}</>}
        back={back}
        actions={<SaveJobButton jobId={job._id} title={job.title} long />}
      />
      <div className="split">
        <div className="stack">
          {isCandidate && (
            <Card
              title="AI Compatibility Estimate"
              action={
                <button type="button" className="btn btn-secondary" disabled={matchMutation.isPending || !isOpen || resumes.length === 0} onClick={() => matchMutation.mutate()}>
                  <Icon name="spark" size={16} />{matchMutation.isPending ? 'Evaluating...' : 'Evaluate Compatibility'}
                </button>
              }
            >
              <div className="stack">
                {resumesQuery.data && resumes.length === 0 ? (
                  <p className="muted ui">Upload a resume to see how it compares with this job. <Link to="/candidate/resume">Upload one</Link></p>
                ) : (
                  <p className="muted ui">
                    Compares {compared?.filename || 'your resume'} with this job.{' '}
                    <Link to={`/candidate/career?jobId=${job._id}`}>See skill gaps</Link>
                    {' or '}
                    <Link
                      to="/candidate/ats"
                      state={{ jobTitle: job.title, jobDescription: `${job.description}\n\nRequirements\n${[...job.requirements, ...job.skills].join('\n')}` }}
                    >
                      improve your resume for it
                    </Link>
                  </p>
                )}
                <div aria-live="polite">
                  {matchMutation.isPending && <p className="ui">Reading your resume and comparing it...</p>}
                  {matchMutation.error && <Message value={{ ok: false, text: errorText(matchMutation.error) }} />}
                </div>
                {matchMutation.data && !matchMutation.isPending && (
                  <>
                    <MatchBreakdown match={matchMutation.data} />
                    {matchMutation.data.evaluationStatus !== 'insufficient_data' && (
                      <ModelAdvice
                        key={matchMutation.data._id}
                        className="divided"
                        title="Why you fit, in plain words"
                        intro="Get one sentence on what each skill means for this job."
                        action="Explain my match"
                        ask={() => askFitExplanation(matchMutation.data._id)}
                      />
                    )}
                  </>
                )}
              </div>
            </Card>
          )}

          <Card title="About the job"><p className="prose">{job.description}</p></Card>
          <Card title="Requirements">
            <div className="stack">
              <ul className="bullets">{job.requirements.map((req, idx) => <li key={idx}>{req}</li>)}</ul>
              {job.skills.length > 0 && <ul className="chips" aria-label="Skills">{job.skills.map((s) => <li key={s} className="chip">{s}</li>)}</ul>}
              {isCandidate && <RequirementsRead jobId={job._id} />}
            </div>
          </Card>
          {job.company && (
            <Card title={`About ${job.company.name}`}>
              <div className="stack stack-tight">
                {job.company.description && <p className="prose">{job.company.description}</p>}
                {asLink(job.company.website) && <p className="ui"><a href={asLink(job.company.website)} target="_blank" rel="noopener noreferrer">{job.company.website}</a></p>}
                <p className="muted small">{job.company.isDemo ? 'Invented for the HireLens demo.' : job.company.isVerified ? 'An administrator verified this company.' : 'This company has not been verified yet.'}</p>
              </div>
            </Card>
          )}
        </div>

        <div className="stack sticky-side">
          <Card>
            <dl className="facts">
              <div><dt>Location</dt><dd>{placeText(job.location)}</dd></div>
              <div><dt>Job type</dt><dd>{sentence(job.jobType)}</dd></div>
              <div><dt>Experience</dt><dd>{levelText(job.experienceLevel)}</dd></div>
              {salary && <div><dt>Salary</dt><dd>{salary}</dd></div>}
              <div><dt>Last day to apply</dt><dd>{shortDate(job.applicationDeadline)}</dd></div>
              {!isOpen && <div><dt>Status</dt><dd><StatusBadge status={job.status === 'active' ? 'closed' : job.status} /></dd></div>}
            </dl>
          </Card>
          {!user && isOpen && (
            <Link to="/login" state={{ from: `/candidate/jobs/${job._id}` }} className="btn btn-primary btn-lg">Sign in to apply</Link>
          )}
          {(!user || isCandidate) && !isOpen && <Note>This job is no longer accepting applications.</Note>}
          {isCandidate && application && !justApplied && (
            <Card title="You applied for this job">
              <div className="stack stack-tight">
                <div><StatusBadge status={application.status} /></div>
                <p className="ui"><Link to={`/candidate/applications/${application._id}`}>Open your application</Link></p>
              </div>
            </Card>
          )}
          {isOtherSide && isOpen && (
            <Note>{user?.isDemo ? 'This is a real job. The demo account can only apply for sample jobs.' : 'This is a sample job from the demo, so you cannot apply for it.'}</Note>
          )}
          {isCandidate && !isOtherSide && isOpen && (!application || justApplied) && (
            <Card title="Apply for this Position">
              <ApplyForm job={job} resumes={resumes} resumeId={selectedResumeId} onResume={(next) => { setChosenResumeId(next); matchMutation.reset(); }} onApplied={() => setJustApplied(true)} />
            </Card>
          )}
        </div>
      </div>
    </>
  );
};

export const JobDetailPage: React.FC = () => {
  const { jobId = '' } = useParams<{ jobId: string }>();
  return <JobDetail key={jobId} id={jobId} />;
};
