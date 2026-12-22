import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { Icon } from '../../components/ui/Icon';
import { placeText, salaryText, sentence, shortDate } from '../../services/format';
import type { Job } from '../../types/api';
import { useSavedJobs } from './savedJobs';

const LEVEL = { entry: 'Entry level', mid: 'Mid level', senior: 'Senior', lead: 'Lead', manager: 'Manager' } as const;
export const levelText = (level: Job['experienceLevel']) => LEVEL[level] || level;

export const SaveJobButton: React.FC<{ jobId: string; title: string; long?: boolean }> = ({ jobId, title, long }) => {
  const { user } = useAuth();
  const { ids, toggle } = useSavedJobs(user?._id || '');
  if (user?.role !== 'candidate') return null;
  const saved = ids.includes(jobId);
  return (
    <button type="button" className={`btn ${long ? 'btn-secondary' : 'btn-quiet'} above`} aria-pressed={saved} aria-label={`Save ${title}`} onClick={() => toggle(jobId)}>
      <Icon name={saved ? 'check' : 'bookmark'} size={16} />{saved ? 'Saved' : 'Save'}
    </button>
  );
};

const initialsOf = (name = '') => (name.match(/(?<=^|\s)[\p{L}\p{N}]/gu) || ['·']).slice(0, 2).join('').toUpperCase();

/** One job in a list. The whole card opens it. */
export const JobCard: React.FC<{ job: Job; base: string; action?: React.ReactNode; children?: React.ReactNode }> = ({ job, base, action, children }) => {
  const salary = salaryText(job.salary);
  return (
    <article className="card job-card">
      <div className="ai-row">
        <p className="job-company">
          <span className="monogram" aria-hidden="true">{initialsOf(job.company?.name)}</span>
          <span>{job.company?.name || 'Company'}</span>
          {job.company?.isDemo ? <span className="badge">Sample</span> : job.company?.isVerified && <span className="badge badge-info">Verified</span>}
        </p>
        {action}
      </div>
      <h2 className="record-title"><Link to={`${base}/${job._id}`}>{job.title}</Link></h2>
      <p className="job-tags">
        {[placeText(job.location), sentence(job.jobType), levelText(job.experienceLevel)].filter(Boolean).map((t) => <span key={t} className="chip">{t}</span>)}
      </p>
      {children}
      {(salary || job.applicationDeadline) && (
        <p className="job-foot small">
          <span>{salary}</span>
          {job.applicationDeadline && <span className="muted">Apply by {shortDate(job.applicationDeadline)}</span>}
        </p>
      )}
    </article>
  );
};
