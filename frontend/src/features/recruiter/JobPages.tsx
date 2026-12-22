import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Icon } from '../../components/ui/Icon';
import { apiRequest } from '../../services/api/client';
import { LoadingState, ErrorState, EmptyState, StatusBadge } from '../../components/ui/StateViews';
import { ConfirmButton, Message, Pager } from '../../components/ui/Controls';
import { Card, Note, PageHeader } from '../../components/ui/Page';
import { toast } from '../../components/ui/Toasts';
import { errorText, placeText, plural, salaryText, sentence, shortDate } from '../../services/format';
import type { Job } from '../../types/api';
import { RequirementsRead } from '../ai/RequirementsRead';
import { levelText } from '../jobs/JobCard';
import { JobForm } from './JobForm';
import { NeedsCompany, StatusBars, useMyCompany, useMyJob, useStatusCounts } from './queries';

const DONE: Record<string, string> = { active: 'The job is open again.', paused: 'The job is paused.', closed: 'The job is closed.' };

const isExpired = (job: Job) => job.status === 'active' && new Date(job.applicationDeadline) < new Date();

/** Opening, pausing, closing and deleting one job. */
const JobActions: React.FC<{ job: Job; onDeleted?: () => void }> = ({ job, onDeleted }) => {
  const qc = useQueryClient();
  const change = useMutation({
    mutationFn: (status?: string) =>
      status
        ? apiRequest(`/jobs/${job._id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
        : apiRequest(`/jobs/${job._id}`, { method: 'DELETE' }),
    onSuccess: (_res, status) => {
      toast(!status ? 'The job was deleted.' : job.status === 'draft' ? 'The job is published.' : DONE[status]);
      if (!status) onDeleted?.();
      void qc.invalidateQueries({ queryKey: ['my-jobs'] });
      void qc.invalidateQueries({ queryKey: ['job', job._id] });
    },
  });

  return (
    <>
      {change.error && <div className="full"><Message value={{ ok: false, text: errorText(change.error) }} /></div>}
      <Link className="btn btn-secondary" to={`/recruiter/jobs/${job._id}/edit`}>Edit</Link>
      {job.status !== 'active' && !job.isModerated && (
        <button type="button" className="btn btn-secondary" disabled={change.isPending} onClick={() => change.mutate('active')}>
          {job.status === 'draft' ? 'Publish' : 'Activate'}
        </button>
      )}
      {job.status === 'active' && (
        <button type="button" className="btn btn-secondary" disabled={change.isPending} onClick={() => change.mutate('paused')}>Pause</button>
      )}
      {(job.status === 'active' || job.status === 'paused') && (
        <ConfirmButton label="Close" question="Close this job? Nobody can apply any more." disabled={change.isPending} onConfirm={() => change.mutate('closed')} />
      )}
      {job.totalApplications > 0 ? (
        <Link className="btn btn-secondary" to={`/recruiter/applicants?jobId=${job._id}`}>See applicants</Link>
      ) : (
        <ConfirmButton label="Delete" question="Delete this job?" disabled={change.isPending} onConfirm={() => change.mutate(undefined)} />
      )}
    </>
  );
};

const JobNotes: React.FC<{ job: Job }> = ({ job }) => (
  <>
    {job.isModerated && <Note tone="bad">Taken offline by an administrator: {job.moderationReason}</Note>}
    {isExpired(job) && <Note tone="warning">The last day to apply has passed, so nobody can apply. Edit the job to choose a later one.</Note>}
  </>
);

export const RecruiterJobsPage: React.FC = () => {
  const companyQ = useMyCompany();
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['my-jobs', page],
    queryFn: () => apiRequest<{ jobs: Job[] }>(`/jobs/my/posted?limit=20&page=${page}`),
  });
  const jobs = data?.data.jobs || [];
  const problem = error || companyQ.error;

  return (
    <>
      <PageHeader
        title="Jobs" guide="recruiterJobs"
        description="Everything you have posted, and your drafts."
        actions={companyQ.data && <Link to="/recruiter/jobs/new" className="btn btn-primary"><Icon name="plus" size={16} />New job</Link>}
      />
      <div className="stack">
        {companyQ.data === null && <NeedsCompany />}
        {(isLoading || companyQ.isLoading) && <LoadingState />}
        {problem && <ErrorState message={errorText(problem)} onRetry={() => { void refetch(); void companyQ.refetch(); }} />}
        {data && !problem && jobs.length === 0 && (
          <EmptyState title="No jobs posted yet" description={companyQ.data ? 'Write your first one. You can save it as a draft.' : undefined} />
        )}
        {!problem && jobs.length > 0 && (
          <div className="rows">
            {jobs.map((job) => (
              <article key={job._id} className="stack" aria-label={job.title}>
                <div className="ai-row">
                  <div>
                    <h2 className="record-title"><Link to={`/recruiter/jobs/${job._id}`}>{job.title}</Link></h2>
                    <p className="muted ui">
                      {[plural(job.totalApplications, 'applicant'), placeText(job.location), `Last day to apply: ${shortDate(job.applicationDeadline)}`].join(' · ')}
                    </p>
                  </div>
                  <StatusBadge status={job.status} />
                </div>
                <JobNotes job={job} />
                {companyQ.data && <div className="row"><JobActions job={job} /></div>}
              </article>
            ))}
          </div>
        )}
        <Pager meta={data?.meta} onPage={setPage} />
      </div>
    </>
  );
};

export const NewJobPage: React.FC = () => {
  const navigate = useNavigate();
  const companyQ = useMyCompany();
  return (
    <div className="narrow">
      <PageHeader title="Post a job" guide="newJob" back={{ to: '/recruiter/jobs', label: 'All jobs' }} description="Write what the work is and what someone needs to do it." />
      {companyQ.isLoading && <LoadingState />}
      {companyQ.error && <ErrorState message={errorText(companyQ.error)} onRetry={() => void companyQ.refetch()} />}
      {companyQ.data === null && <NeedsCompany />}
      {companyQ.data && (
        <div className="card">
          <JobForm onDone={(text) => { toast(text); navigate('/recruiter/jobs'); }} />
        </div>
      )}
    </div>
  );
};

/** Loads the job of a page, or says why it cannot be shown. */
const WithJob: React.FC<{ children: (job: Job) => React.ReactNode }> = ({ children }) => {
  const { jobId = '' } = useParams<{ jobId: string }>();
  const { data: job, isLoading, error, refetch } = useMyJob(jobId);
  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={errorText(error)} onRetry={() => void refetch()} />;
  if (!job) {
    return (
      <EmptyState
        isPage title="Job not found" description="It may have been deleted."
        action={<Link to="/recruiter/jobs" className="btn btn-primary">See all jobs</Link>}
      />
    );
  }
  return <React.Fragment key={job._id}>{children(job)}</React.Fragment>;
};

export const EditJobPage: React.FC = () => {
  const navigate = useNavigate();
  return (
    <WithJob>
      {(job) => {
        const back = `/recruiter/jobs/${job._id}`;
        return (
          <div className="narrow">
            <PageHeader title="Edit job" description={job.title} back={{ to: back, label: 'Back to the job' }} />
            <div className="stack">
              <JobNotes job={job} />
              <div className="card">
                <JobForm job={job} onCancel={() => navigate(back)} onDone={(text) => { toast(text); navigate(back); }} />
              </div>
            </div>
          </div>
        );
      }}
    </WithJob>
  );
};

const JobOverview: React.FC<{ job: Job }> = ({ job }) => {
  const navigate = useNavigate();
  const pipeline = useStatusCounts(job.totalApplications > 0, job._id);
  const { salary } = job;
  const hidden = salary?.isVisible === false;
  const pay = salaryText(salary && { ...salary, isVisible: true });
  return (
    <>
      <PageHeader title={job.title} back={{ to: '/recruiter/jobs', label: 'All jobs' }} actions={<StatusBadge status={job.status} />} />
      <div className="stack">
        <JobNotes job={job} />
        <div className="row"><JobActions job={job} onDeleted={() => navigate('/recruiter/jobs', { replace: true })} /></div>
        <div className="split">
          <div className="stack">
            <Card title="Where applications stand">
              {job.totalApplications === 0 && <p className="muted ui">Nobody has applied yet.</p>}
              {pipeline.error && <ErrorState message={errorText(pipeline.error)} onRetry={pipeline.refetch} />}
              {job.totalApplications > 0 && !pipeline.error && (
                pipeline.isLoading ? <LoadingState rows={2} /> : <StatusBars counts={pipeline.counts} jobId={job._id} />
              )}
            </Card>
            <Card title="About the job"><p className="prose">{job.description}</p></Card>
            <Card title="Requirements">
              <div className="stack">
                <ul className="bullets">{job.requirements.map((text, i) => <li key={i}>{text}</li>)}</ul>
                <RequirementsRead jobId={job._id} showModelReview />
              </div>
            </Card>
          </div>
          <div className="stack">
            <Card title="Details">
              <div className="stack">
                <dl className="facts">
                  <div><dt>Location</dt><dd>{placeText(job.location)}</dd></div>
                  <div><dt>Job type</dt><dd>{sentence(job.jobType)}</dd></div>
                  <div><dt>Experience</dt><dd>{levelText(job.experienceLevel)}</dd></div>
                  <div><dt>Salary</dt><dd>{pay ? `${pay}${hidden ? ' (not shown to candidates)' : ''}` : 'Not given'}</dd></div>
                  <div><dt>Last day to apply</dt><dd>{shortDate(job.applicationDeadline)}</dd></div>
                </dl>
                {job.skills.length > 0 && <ul className="chips" aria-label="Skills">{job.skills.map((s) => <li key={s} className="chip">{s}</li>)}</ul>}
                {job.status === 'active' && <p className="ui"><Link to={`/jobs/${job._id}`}>See it as candidates do</Link></p>}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
};

export const RecruiterJobPage: React.FC = () => <WithJob>{(job) => <JobOverview job={job} />}</WithJob>;
