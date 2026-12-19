import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import { useAuth } from '../../app/providers/AuthProvider';
import { LoadingState, ErrorState, EmptyState, StatusBadge } from '../../components/ui/StateViews';
import { ConfirmButton, Message, Pager } from '../../components/ui/Controls';
import { dateTime, errorText, words } from '../../services/format';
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
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => apiRequest<{ overview: Overview }>('/admin/overview'),
  });

  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState message={errorText(error)} />;

  const ov = data.data.overview;
  const figures: Array<[string, React.ReactNode]> = [
    ['Total Users', ov.totalUsers],
    ['Candidates / Recruiters', `${ov.candidateCount} / ${ov.recruiterCount}`],
    ['Companies', ov.companyCount],
    ['Active Jobs', ov.activeJobs],
    ['Pending Verifications', ov.pendingVerifications],
    ['Total Applications', ov.totalApplications],
  ];
  return (
    <div className="stack">
      <h1>Platform Administration</h1>
      <div className="grid-3">
        {figures.map(([label, value]) => (
          <div key={label} className="card"><h3>{label}</h3><p style={{ fontSize: '1.5rem', fontWeight: 700 }}>{value}</p></div>
        ))}
      </div>
    </div>
  );
};

/** A searchable, filtered, paged list and one kind of change to its rows. */
function useAdminList<T>(path: string, filterName?: string, initialFilter = '') {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(initialFilter);
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ page: String(page) });
  if (search.trim()) params.set('search', search.trim());
  if (filterName && filter) params.set(filterName, filter);

  const query = useQuery({
    queryKey: ['admin', path, params.toString()],
    queryFn: () => apiRequest<T>(`${path}?${params.toString()}`),
  });
  const change = useMutation({
    mutationFn: ({ url, body = {} }: { url: string; body?: object }) =>
      apiRequest(url, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin'] }),
  });
  return {
    query, change, search, filter, setPage,
    setSearch: (text: string) => { setSearch(text); setPage(1); },
    setFilter: (value: string) => { setFilter(value); setPage(1); },
  };
}

function AdminList<T>({ title, list, filters, searchLabel, count, children }: {
  title: string;
  list: ReturnType<typeof useAdminList<T>>;
  filters?: Array<[string, string]>;
  searchLabel?: string;
  count: number;
  children: React.ReactNode;
}) {
  const { query, change } = list;
  return (
    <div className="stack">
      <h1>{title}</h1>
      {(searchLabel || filters) && (
        <div className="row">
          {searchLabel && <input className="input" style={{ maxWidth: 300 }} type="search" maxLength={100} aria-label={searchLabel} placeholder={searchLabel} value={list.search} onChange={(e) => list.setSearch(e.target.value)} />}
          {filters && (
            <select className="select" style={{ maxWidth: 220 }} aria-label="Filter" value={list.filter} onChange={(e) => list.setFilter(e.target.value)}>
              {filters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          )}
        </div>
      )}
      {change.error && <Message value={{ ok: false, text: errorText(change.error) }} />}
      {query.isLoading && <LoadingState />}
      {query.error && <ErrorState message={errorText(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && count === 0 && <EmptyState title="Nothing found" />}
      {children}
      <Pager meta={query.data?.meta} onPage={list.setPage} />
    </div>
  );
}

const EmailState: React.FC<{ verified?: boolean }> = ({ verified }) =>
  verified ? null : <span className="badge badge-warning">email not confirmed</span>;

export const AdminVerificationsPage: React.FC = () => {
  const list = useAdminList<{ companies: Company[] }>('/admin/companies', 'verificationStatus', 'pending');
  const companies = list.query.data?.data.companies || [];
  return (
    <AdminList
      title="Company Verifications"
      list={list}
      count={companies.length}
      searchLabel="Search company name"
      filters={[['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['', 'All']]}
    >
      {companies.map((c) => (
        <article key={c._id} className="card stack" aria-label={c.name}>
          <div className="ai-row">
            <div>
              <strong>{c.name}</strong> ({c.industry}) {c.website && <a href={c.website} target="_blank" rel="noopener noreferrer">{c.website}</a>}
              <p style={{ margin: '0.25rem 0' }}>{c.description}</p>
              <span className="ai-muted">{c.user?.name} ({c.user?.email})</span> <EmailState verified={c.user?.isEmailVerified} />
              {c.verificationReason && <p className="ai-muted" style={{ margin: '0.25rem 0' }}>Reason: {c.verificationReason}</p>}
            </div>
            <StatusBadge status={c.isVerified ? 'approved' : c.verificationStatus || 'pending'} />
          </div>
          <div className="row">
            {!c.isVerified && (
              <button type="button" className="btn btn-primary" disabled={list.change.isPending} onClick={() => list.change.mutate({ url: `/companies/${c._id}/verify` })}>
                Approve
              </button>
            )}
            {c.verificationStatus !== 'rejected' && (
              <ConfirmButton
                label="Reject"
                question="Reject this company?"
                reason="Reason, shown to the company"
                disabled={list.change.isPending}
                onConfirm={(reason) => list.change.mutate({ url: `/admin/companies/${c._id}/reject`, body: { reason } })}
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
    list.change.mutate({ url: `/admin/users/${u._id}/status`, body: { isActive } });
  return (
    <AdminList
      title="User Management"
      list={list}
      count={users.length}
      searchLabel="Search name or email"
      filters={[['', 'All roles'], ['candidate', 'Candidates'], ['company', 'Recruiters'], ['admin', 'Administrators']]}
    >
      {users.map((u) => (
        <article key={u._id} className="card ai-row" aria-label={u.name}>
          <div style={{ overflowWrap: 'anywhere' }}>
            <strong>{u.name}</strong> ({u.email}) — <span className="badge badge-info">{u.role}</span> <EmailState verified={u.isEmailVerified} />
          </div>
          {u._id === me?._id ? (
            <span className="ai-muted">You</span>
          ) : u.isActive ? (
            <ConfirmButton label="Deactivate" question="Sign this person out and block them?" disabled={list.change.isPending} onConfirm={() => setActive(u, false)} />
          ) : (
            <button type="button" className="btn btn-secondary" disabled={list.change.isPending} onClick={() => setActive(u, true)}>Activate</button>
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
    list.change.mutate({ url: `/admin/jobs/${job._id}/moderate`, body: { status, reason } });
  return (
    <AdminList
      title="Job Moderation"
      list={list}
      count={jobs.length}
      searchLabel="Search job title"
      filters={[['', 'All'], ['active', 'Active'], ['paused', 'Paused'], ['closed', 'Closed'], ['draft', 'Draft']]}
    >
      {jobs.map((j) => (
        <article key={j._id} className="card stack" aria-label={j.title}>
          <div className="ai-row">
            <div>
              <strong>{j.title}</strong> — {j.company?.name}
              {j.isModerated && <p className="ai-muted" style={{ margin: '0.25rem 0' }}>Taken offline by an administrator: {j.moderationReason}</p>}
            </div>
            <StatusBadge status={j.status} />
          </div>
          <details>
            <summary>Description</summary>
            <p style={{ whiteSpace: 'pre-line' }}>{j.description}</p>
          </details>
          <div className="row">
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
    <AdminList title="Audit Events" list={list} count={events.length}>
      {events.map((ev) => (
        <div key={ev._id} className="card" style={{ overflowWrap: 'anywhere' }}>
          <strong>{words(ev.action)}</strong> on {ev.targetType} ({ev.targetId})
          <p className="ai-muted" style={{ margin: '0.25rem 0' }}>
            {ev.actor ? `${ev.actor.name} (${ev.actor.role})` : 'Deleted account or system'} • {dateTime(ev.createdAt)}
          </p>
        </div>
      ))}
    </AdminList>
  );
};
