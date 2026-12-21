import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import { Message } from '../../components/ui/Controls';
import { endOfDay, errorText, localDate, splitList } from '../../services/format';
import type { Job } from '../../types/api';

const numberOrNull = (text: string) => (text.trim() ? Number(text) : null);
const tomorrow = () => localDate(new Date(Date.now() + 864e5));

/** Creates a job, or changes `job` when it is given. */
export const JobForm: React.FC<{ job?: Job; onDone: (message: string) => void; onCancel?: () => void }> = ({ job, onDone, onCancel }) => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    title: job?.title || '',
    description: job?.description || '',
    requirements: (job?.requirements || []).join('\n'),
    skills: (job?.skills || []).join(', '),
    jobType: job?.jobType || 'full-time',
    experienceLevel: job?.experienceLevel || 'mid',
    city: job?.location?.city || '',
    state: job?.location?.state || '',
    country: job?.location?.country ?? 'India',
    min: job?.salary?.min?.toString() || '',
    max: job?.salary?.max?.toString() || '',
    currency: job?.salary?.currency || 'INR',
    deadline: job ? localDate(job.applicationDeadline) : '',
  });
  const [isRemote, setIsRemote] = useState(Boolean(job?.location?.isRemote));
  const [isVisible, setIsVisible] = useState(job?.salary?.isVisible !== false);

  const field = (name: keyof typeof form) => ({
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm({ ...form, [name]: e.target.value }),
  });

  const mutation = useMutation({
    mutationFn: (status?: 'active' | 'draft') => {
      const { title, description, jobType, experienceLevel, city, state, country, deadline } = form;
      const deadlineChanged = !job || deadline !== localDate(job.applicationDeadline);
      const body = {
        title, description, jobType, experienceLevel,
        requirements: splitList(form.requirements, '\n'),
        skills: splitList(form.skills, ','),
        location: { city, state, country, isRemote },
        salary: { min: numberOrNull(form.min), max: numberOrNull(form.max), currency: form.currency, isVisible },
        // A job that is already closed keeps its past deadline while its text is corrected.
        ...(deadlineChanged ? { applicationDeadline: endOfDay(deadline) } : {}),
        ...(status ? { status } : {}),
      };
      return apiRequest(job ? `/jobs/${job._id}` : '/jobs', { method: job ? 'PATCH' : 'POST', body: JSON.stringify(body) });
    },
    onSuccess: (_res, status) => {
      void queryClient.invalidateQueries({ queryKey: ['my-jobs'] });
      if (job) void queryClient.invalidateQueries({ queryKey: ['job', job._id] });
      onDone(job ? 'Job saved.' : status === 'draft' ? 'Draft saved.' : 'Job created.');
    },
  });

  return (
    <form
      className="stack"
      aria-label={job ? `Edit ${job.title}` : 'New job'}
      onSubmit={(e) => {
        e.preventDefault();
        const draft = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'draft';
        mutation.mutate(job ? undefined : draft ? 'draft' : 'active');
      }}
    >
      <label>Job title<input className="input" required minLength={3} maxLength={100} {...field('title')} /></label>
      <label>Description (min 50 chars)<textarea className="textarea" required minLength={50} maxLength={5000} rows={4} {...field('description')} /></label>
      <div>
        <label>Requirements (one per line)<textarea className="textarea" required rows={5} aria-describedby="requirements-hint" {...field('requirements')} /></label>
        <span className="hint" id="requirements-hint">Start a line with “Nice to have:” when it is a bonus. It then counts less in estimates.</span>
      </div>
      <label>Required skills, comma separated (optional)<input className="input" {...field('skills')} /></label>
      <div className="grid-3">
        <label>
          Job type
          <select className="select" {...field('jobType')}>
            <option value="full-time">Full-time</option>
            <option value="part-time">Part-time</option>
            <option value="contract">Contract</option>
            <option value="internship">Internship</option>
            <option value="remote">Remote</option>
          </select>
        </label>
        <label>
          Experience level
          <select className="select" {...field('experienceLevel')}>
            <option value="entry">Entry</option>
            <option value="mid">Mid</option>
            <option value="senior">Senior</option>
            <option value="lead">Lead</option>
            <option value="manager">Manager</option>
          </select>
        </label>
        <label>Last day to apply<input className="input" type="date" required min={job ? undefined : tomorrow()} {...field('deadline')} /></label>
        <label>City<input className="input" maxLength={100} {...field('city')} /></label>
        <label>State<input className="input" maxLength={100} {...field('state')} /></label>
        <label>Country<input className="input" maxLength={100} {...field('country')} /></label>
        <label>Salary from<input className="input" type="number" min={0} {...field('min')} /></label>
        <label>Salary to<input className="input" type="number" min={0} {...field('max')} /></label>
        <label>
          Currency
          <select className="select" {...field('currency')}>
            {['INR', 'USD', 'EUR', 'GBP'].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      </div>
      <label className="check"><input type="checkbox" checked={isRemote} onChange={(e) => setIsRemote(e.target.checked)} /> Remote work is possible</label>
      <label className="check"><input type="checkbox" checked={isVisible} onChange={(e) => setIsVisible(e.target.checked)} /> Show the salary to candidates</label>
      {mutation.error && <Message value={{ ok: false, text: errorText(mutation.error) }} />}
      <div className="row">
        <button type="submit" className="btn btn-primary" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving...' : job ? 'Save Changes' : 'Publish Job'}
        </button>
        {!job && <button type="submit" value="draft" className="btn btn-secondary" disabled={mutation.isPending}>Save as Draft</button>}
        {onCancel && <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
};
