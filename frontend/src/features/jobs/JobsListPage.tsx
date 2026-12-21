import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useAuth } from '../../app/providers/AuthProvider';
import { jobsBase } from '../../app/router/paths';
import { Pager, useSettled } from '../../components/ui/Controls';
import { Icon } from '../../components/ui/Icon';
import { PageHeader } from '../../components/ui/Page';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StateViews';
import { apiRequest } from '../../services/api/client';
import { errorText, plural } from '../../services/format';
import type { Job } from '../../types/api';
import { SmartJobSearch } from '../ai/SmartJobSearch';
import { JobCard, SaveJobButton } from './JobCard';

const FILTERS = ['search', 'city', 'jobType', 'experienceLevel', 'isRemote', 'minSalary', 'sort'];

export const JobsListPage: React.FC = () => {
  const { user } = useAuth();
  const base = jobsBase(user?.role);
  // The filters live in the address, so that going back or sharing the page keeps them.
  const [params, setParams] = useSearchParams();
  const get = (name: string) => params.get(name) || '';
  const set = (changes: Record<string, string>) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (!('page' in changes)) next.delete('page');
      Object.entries(changes).forEach(([name, value]) => (value ? next.set(name, value) : next.delete(name)));
      return next;
    }, { replace: true });

  const [typed, setTyped] = useState({ search: get('search'), city: get('city'), minSalary: get('minSalary') });
  const settled = useSettled(typed);
  useEffect(() => {
    const changed = Object.entries(settled).map(([name, value]) => [name, value.trim()]).filter(([name, value]) => value !== get(name));
    if (changed.length > 0) set(Object.fromEntries(changed));
    // Only typing moves text into the address.
  }, [settled]);
  useEffect(() => {
    if (params.size === 0) setTyped({ search: '', city: '', minSalary: '' }); // The menu link leads here without filters.
  }, [params]);

  const smart = get('mode') === 'words';
  const query = new URLSearchParams({ page: get('page') || '1', limit: '10' });
  FILTERS.forEach((name) => { if (get(name)) query.set(name, get(name)); });
  const filtered = FILTERS.some((name) => name !== 'sort' && get(name));

  const { data, isLoading, isPlaceholderData, error, refetch } = useQuery({
    queryKey: ['jobs', query.toString()],
    queryFn: () => apiRequest<{ jobs: Job[] }>(`/jobs?${query.toString()}`),
    enabled: !smart,
    placeholderData: keepPreviousData,
  });
  const jobs = data?.data.jobs || [];
  const clear = () => {
    setTyped({ search: '', city: '', minSalary: '' });
    setParams({}, { replace: true });
  };
  const text = (name: keyof typeof typed) => ({
    className: 'input', value: typed[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setTyped({ ...typed, [name]: e.target.value }),
  });

  return (
    <>
      <PageHeader
        title="Discover Opportunities"
        description={smart ? 'Say what you are looking for. Skills are matched by meaning, so FastAPI also counts as Python.' : 'Open jobs from companies on HireLens.'}
        actions={
          <button type="button" className="btn btn-secondary" onClick={() => set({ mode: smart ? '' : 'words' })}>
            {smart ? 'Use filters' : 'Search in your own words'}
          </button>
        }
      />
      {smart ? (
        <SmartJobSearch base={base} actionFor={(job) => <SaveJobButton jobId={job._id} title={job.title} />} />
      ) : (
        <div className="stack">
          <div className="toolbar">
          <div className="row" role="search">
            <div className="search">
              <Icon name="search" />
              <input type="search" aria-label="Search title or skills" placeholder="Title or skill" maxLength={200} {...text('search')} />
            </div>
            <div className="field-city"><input aria-label="City" placeholder="City" maxLength={100} {...text('city')} /></div>
          </div>
          <div className="filters">
            <select className="select" aria-label="Job type" value={get('jobType')} onChange={(e) => set({ jobType: e.target.value })}>
              <option value="">All job types</option>
              <option value="full-time">Full-time</option>
              <option value="part-time">Part-time</option>
              <option value="contract">Contract</option>
              <option value="internship">Internship</option>
              <option value="remote">Remote</option>
            </select>
            <select className="select" aria-label="Experience level" value={get('experienceLevel')} onChange={(e) => set({ experienceLevel: e.target.value })}>
              <option value="">All levels</option>
              <option value="entry">Entry</option>
              <option value="mid">Mid</option>
              <option value="senior">Senior</option>
              <option value="lead">Lead</option>
              <option value="manager">Manager</option>
            </select>
            <div className="field-salary"><input type="number" min={0} aria-label="Lowest salary, in the currency of the job" placeholder="Salary from" {...text('minSalary')} /></div>
            <select className="select" aria-label="Sort by" value={get('sort')} onChange={(e) => set({ sort: e.target.value })}>
              <option value="">Newest first</option>
              <option value="applicationDeadline">Closing soon</option>
              <option value="-salary.max">Highest salary</option>
            </select>
            <label className="check">
              <input type="checkbox" checked={get('isRemote') === 'true'} onChange={(e) => set({ isRemote: e.target.checked ? 'true' : '' })} />
              Remote only
            </label>
            {filtered && <button type="button" className="btn btn-quiet" onClick={clear}>Clear filters</button>}
          </div>
          </div>
          {(get('minSalary') || get('sort').includes('salary')) && (
            <p className="muted small">Only jobs that show a salary are listed. Amounts are compared as written, whatever their currency.</p>
          )}

          {isLoading && <LoadingState message="Loading jobs..." />}
          {error && <ErrorState message={errorText(error)} onRetry={() => void refetch()} />}
          {data && !error && (
            <p className="muted ui" role="status">{data.meta ? plural(data.meta.total, 'open job') : ''}</p>
          )}
          {data && !error && jobs.length === 0 && (
            <EmptyState
              title="No jobs found"
              description={filtered ? 'Nothing matches all of these filters.' : 'There are no open jobs at the moment.'}
              action={filtered && <button type="button" className="btn btn-primary" onClick={clear}>Show all jobs</button>}
            />
          )}
          <div className="grid-2" aria-busy={isPlaceholderData}>
            {jobs.map((job) => <JobCard key={job._id} job={job} base={base} action={<SaveJobButton jobId={job._id} title={job.title} />} />)}
          </div>
          <Pager meta={data?.meta} onPage={(p) => { set({ page: String(p) }); document.documentElement.scrollTop = 0; }} />
        </div>
      )}
    </>
  );
};
