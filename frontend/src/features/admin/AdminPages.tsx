import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import { useAuth } from '../../app/providers/AuthProvider';
import { LoadingState, ErrorState, EmptyState, StatusBadge } from '../../components/ui/StateViews';
import { ConfirmButton, Message, Pager, useSettled } from '../../components/ui/Controls';
import { Icon } from '../../components/ui/Icon';
import { Kpis, PageHeader, Spotlight } from '../../components/ui/Page';
import type { GuideName } from '../../components/ui/guides';
import { toast } from '../../components/ui/Toasts';
import { asLink, dateTime, errorText, sentence, words } from '../../services/format';
import type { AuditEventItem, Company, Job, UserProfile } from '../../types/api';

interface Overview {
  totalUsers: number;
  candidateCount: number;
  recruiterCount: number;
  companyCount: number;
  activeJobs: number;
  pendingVerifications: number;
  totalApplications: number;
}

export const AdminDashboardPage: React.FC = () => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => apiRequest<{ overview: Overview }>('/admin/overview'),
  });

  const ov = data?.data.overview;
  return (
    <>
      <Spotlight eyebrow="Administration" title="Overview" description={ov ? `${ov.totalUsers} accounts on HireLens.` : 'The state of HireLens.'}>
        {ov && (
          <Kpis items={[
            { label: 'Companies waiting', icon: 'shield', value: ov.pendingVerifications, to: '/admin/companies', link: 'Review them' },
            { label: 'Active jobs', icon: 'briefcase', value: ov.activeJobs, to: '/admin/jobs?filter=active', link: 'See the list' },
            { label: 'Applications', icon: 'inbox', value: ov.totalApplications },
          ]} />
        )}
      </Spotlight>
      {isLoading && <LoadingState />}
      {!isLoading && (error || !ov) && <ErrorState message={errorText(error)} onRetry={() => void refetch()} />}
      {ov && (
        <div className="stack">
          <h2 className="eyebrow">Accounts</h2>
          <dl className="figures">
            {([
              ['Candidates', ov.candidateCount, '/admin/users?filter=candidate', 'See all candidates'],
              ['Recruiters', ov.recruiterCount, '/admin/users?filter=company', 'See all recruiters'],
              ['Companies', ov.companyCount, '/admin/companies?filter=', 'See all companies'],
            ] as const).map(([label, value, to, link]) => (
              <div key={label} className="figure">
                <dt>{label}</dt>
                <dd>{value}</dd>
                <dd className="small"><Link to={to}>{link}</Link></dd>
              </div>
            ))}
          </dl>
          <div className="grid-3">
            {([
              ['shield', 'Review companies', 'Approve or reject companies. Candidates see who was checked.', '/admin/companies'],
              ['briefcase', 'Moderate jobs', 'Take a job offline with a reason the company sees.', '/admin/jobs'],
              ['list', 'Read the audit trail', 'Every administrative change, newest first.', '/admin/audit-logs'],
            ] as const).map(([icon, title, text, to]) => (
              <Link key={title} to={to} className="card shortcut">
                <span className="icon-tile"><Icon name={icon} /></span>
                <span className="shortcut-title">{title}</span>
                <span className="muted ui">{text}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
};

/** A searchable, filtered, paged list and one kind of change to its rows. */
function useAdminList<T>(path: string, filterName?: string, initialFilter = '') {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [address] = useSearchParams(); // The overview links to filtered lists.
  const [filter, setFilter] = useState(address.get('filter') ?? initialFilter);
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ page: String(page) });
  const settled = useSettled(search.trim());
  if (settled) params.set('search', settled);
  if (filterName && filter) params.set(filterName, filter);

  const query = useQuery({
    queryKey: ['admin', path, params.toString()],
    queryFn: () => apiRequest<T>(`${path}?${params.toString()}`),
    placeholderData: keepPreviousData, // A row with an open dialog must not disappear while a search reloads.
  });
  const change = useMutation({
    mutationFn: ({ url, body = {} }: { url: string; body?: object; done: string }) =>
      apiRequest(url, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (_res, { done }) => {
      toast(done);
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
  });
  return {
    query, change, search, filter, setPage,
    setSearch: (text: string) => { setSearch(text); setPage(1); },
    setFilter: (value: string) => { setFilter(value); setPage(1); },
  };
}

function AdminList<T>({ title, guide, description, list, filters, searchLabel, count, columns, children }: {
  title: string;
  guide: GuideName;
  description: string;
  columns: [string, string];
  list: ReturnType<typeof useAdminList<T>>;
  filters?: Array<[string, string]>;
  searchLabel?: string;
  count: number;
  children: React.ReactNode;
}) {
  const { query, change } = list;
  return (
    <>
      <PageHeader title={title} guide={guide} description={description} />
      <div className="stack">
        {(searchLabel || filters) && (
          <div className="toolbar filters">
            {searchLabel && (
              <div className="search search-narrow">
                <Icon name="search" />
                <input className="input" type="search" maxLength={100} aria-label={searchLabel} placeholder={searchLabel} value={list.search} onChange={(e) => list.setSearch(e.target.value)} />
              </div>
            )}
            {filters && (
              <select className="select" aria-label="Filter" value={list.filter} onChange={(e) => list.setFilter(e.target.value)}>
                {filters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            )}
            {query.data?.meta && <span className="toolbar-count" role="status">{query.data.meta.total} found</span>}
          </div>
        )}
        {change.error && <Message value={{ ok: false, text: errorText(change.error) }} />}
        {query.isLoading && <LoadingState />}
        {query.error && <ErrorState message={errorText(query.error)} onRetry={() => void query.refetch()} />}
        {query.data && count === 0 && <EmptyState title="Nothing found" description="Nothing here matches the search and filter." />}
        {count > 0 && (
          <div className="rows rows-dense">
            <div className="rows-head" aria-hidden="true"><span>{columns[0]}</span><span>{columns[1]}</span></div>
            {children}
          </div>
        )}
        <Pager meta={query.data?.meta} onPage={list.setPage} />
      </div>
    </>
  );
}

const EmailState: React.FC<{ verified?: boolean }> = ({ verified }) =>
  verified ? null : <span className="badge badge-warning">Email not confirmed</span>;

export const AdminVerificationsPage: React.FC = () => {
  const list = useAdminList<{ companies: Company[] }>('/admin/companies', 'verificationStatus', 'pending');
  const companies = list.query.data?.data.companies || [];
  return (
    <AdminList
      title="Company Verifications"
      guide="adminCompanies"
      description="Companies that want to be trusted by candidates. Verified ones can also search beyond their own applicants."
      list={list}
      count={companies.length}
      searchLabel="Search company name"
      filters={[['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['', 'All']]}
      columns={['Company', 'Status']}
    >
      {companies.map((c) => (
        <article key={c._id} className="stack" aria-label={c.name}>
          <div className="ai-row">
            <div>
              <h2 className="record-title">{c.name}</h2>
              <p className="record-meta">{c.industry && <span>{c.industry}</span>}{asLink(c.website) && <a href={asLink(c.website)} target="_blank" rel="noopener noreferrer">{c.website}</a>}</p>
              <p className="ui record-text">{c.description}</p>
              <p className="record-meta"><span>Posted by {c.user?.name}, {c.user?.email}</span><EmailState verified={c.user?.isEmailVerified} /></p>
              {c.verificationReason && <p className="ui">Reason: {c.verificationReason}</p>}
            </div>
            <StatusBadge status={c.isVerified ? 'approved' : c.verificationStatus || 'pending'} />
          </div>
          <div className="record-actions">
            {!c.isVerified && (
              <button type="button" className="btn btn-secondary" disabled={list.change.isPending} onClick={() => list.change.mutate({ url: `/companies/${c._id}/verify`, done: 'The company is verified.' })}>
                <Icon name="check" size={16} />Approve
              </button>
            )}
            {c.verificationStatus !== 'rejected' && (
              <ConfirmButton
                label="Reject"
                question="Reject this company?"
                reason="Reason, shown to the company"
                disabled={list.change.isPending}
                onConfirm={(reason) => list.change.mutate({ url: `/admin/companies/${c._id}/reject`, body: { reason }, done: 'The company was told why.' })}
              />
            )}
          </div>
        </article>
      ))}
    </AdminList>
  );
};

export const AdminUsersPage: React.FC = () => {
  const { user: me } = useAuth();
  const list = useAdminList<{ users: UserProfile[] }>('/admin/users', 'role');
  const users = list.query.data?.data.users || [];
  const setActive = (u: UserProfile, isActive: boolean) =>
    list.change.mutate({ url: `/admin/users/${u._id}/status`, body: { isActive }, done: isActive ? 'The account is active again.' : 'The account is blocked.' });
  return (
    <AdminList
      title="User Management"
      guide="adminUsers"
      description="Everyone with an account. Deactivating signs a person out and blocks them."
      list={list}
      count={users.length}
      searchLabel="Search name or email"
      filters={[['', 'All roles'], ['candidate', 'Candidates'], ['company', 'Recruiters'], ['admin', 'Administrators']]}
      columns={['Account', 'Action']}
    >
      {users.map((u) => (
        <article key={u._id} className="ai-row record-user" aria-label={u.name}>
          <span className="avatar avatar-quiet" aria-hidden="true">{u.name.slice(0, 1).toUpperCase()}</span>
          <div className="grow">
            <h2 className="record-title">{u.name}</h2>
            <p className="muted ui">{u.email}</p>
            <p className="row record-badges">
              <span className="badge">{u.role === 'company' ? 'recruiter' : u.role}</span>
              {!u.isActive && <span className="badge badge-danger">Deactivated</span>}
              <EmailState verified={u.isEmailVerified} />
            </p>
          </div>
          {u._id === me?._id ? (
            <span className="muted ui">You</span>
          ) : u.isActive ? (
            <ConfirmButton label="Deactivate" question="Sign this person out and block them?" disabled={list.change.isPending} onConfirm={() => setActive(u, false)} />
          ) : (
            <button type="button" className="btn btn-secondary" disabled={list.change.isPending} onClick={() => setActive(u, true)}><Icon name="check" size={16} />Activate</button>
          )}
        </article>
      ))}
    </AdminList>
  );
};

export const AdminJobsModerationPage: React.FC = () => {
  const list = useAdminList<{ jobs: Job[] }>('/admin/jobs', 'status');
  const jobs = list.query.data?.data.jobs || [];
  const moderate = (job: Job, status: string, reason = '') =>
    list.change.mutate({ url: `/admin/jobs/${job._id}/moderate`, body: { status, reason }, done: `The job is ${status}. The company was notified.` });
  return (
    <AdminList
      title="Job Moderation"
      guide="adminJobs"
      description="Take a job offline when it breaks the rules. The company sees your reason."
      list={list}
      count={jobs.length}
      searchLabel="Search job title"
      filters={[['', 'All'], ['active', 'Active'], ['paused', 'Paused'], ['closed', 'Closed'], ['draft', 'Draft']]}
      columns={['Job', 'Status']}
    >
      {jobs.map((j) => (
        <article key={j._id} className="stack" aria-label={j.title}>
          <div className="ai-row">
            <div>
              <h2 className="record-title">{j.title}</h2>
              <p className="record-meta"><span>{j.company?.name}</span></p>
              {j.isModerated && <p className="ui record-text">Taken offline by an administrator: {j.moderationReason}</p>}
            </div>
            <StatusBadge status={j.status} />
          </div>
          <details>
            <summary>Description</summary>
            <p className="prose ui record-text">{j.description}</p>
          </details>
          <div className="record-actions">
            {(j.status === 'active' || j.status === 'draft') && (
              <ConfirmButton label="Pause" danger={false} question="Take this job offline?" reason="Reason, shown to the company" disabled={list.change.isPending} onConfirm={(r) => moderate(j, 'paused', r)} />
            )}
            {j.status !== 'closed' && (
              <ConfirmButton label="Close" question="Close this job?" reason="Reason, shown to the company" disabled={list.change.isPending} onConfirm={(r) => moderate(j, 'closed', r)} />
            )}
            {j.isModerated && j.status !== 'active' && (
              <button type="button" className="btn btn-secondary" disabled={list.change.isPending} onClick={() => moderate(j, 'active')}>Reactivate</button>
            )}
          </div>
        </article>
      ))}
    </AdminList>
  );
};

export const AdminAuditLogPage: React.FC = () => {
  const list = useAdminList<{ events: AuditEventItem[] }>('/admin/audit-events');
  const events = list.query.data?.data.events || [];
  return (
    <AdminList title="Audit log" guide="audit" description="Who did what, newest first. This record cannot be changed." list={list} count={events.length} columns={['Event', 'When']}>
      {events.map((ev) => (
        <article key={ev._id} className="ai-row record-event" aria-label={words(ev.action)}>
          <div>
            <h2 className="record-title">{sentence(ev.action)}</h2>
            <p className="record-meta">
              <span>{ev.actor ? `${ev.actor.name}, ${ev.actor.role === 'company' ? 'recruiter' : ev.actor.role}` : 'Deleted account or system'}</span>
              <span>{ev.targetType} <span className="mono">{ev.targetId}</span></span>
            </p>
          </div>
          <time className="muted small" dateTime={ev.createdAt}>{dateTime(ev.createdAt)}</time>
        </article>
      ))}
    </AdminList>
  );
};
