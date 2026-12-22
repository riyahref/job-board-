import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../app/providers/AuthProvider';
import { apiRequest } from '../../services/api/client';
import { PageHeader } from '../../components/ui/Page';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/StateViews';
import { Message, Pager } from '../../components/ui/Controls';
import { dateTime, errorText } from '../../services/format';
import type { NotificationItem, UserRole } from '../../types/api';

/** The page a notification is about. */
function target({ type, metadata: m = {} }: NotificationItem, role?: UserRole): [string, string] | null {
  if (role === 'admin') return type === 'company_verification' ? ['/admin/companies', 'Open the list'] : null;
  if (type.startsWith('interview')) {
    if (role === 'company') return ['/recruiter/interviews', 'See the interview'];
    return [m.applicationId ? `/candidate/applications/${m.applicationId}` : '/candidate/applications', 'See the interview'];
  }
  if (type === 'company_verification') return role === 'company' ? ['/recruiter/company', 'See your company'] : null;
  if (m.resumeId) return [`/candidate/resume/analysis?resumeId=${m.resumeId}`, 'See the analysis'];
  if (!m.applicationId) return role === 'company' && m.jobId ? [`/recruiter/jobs/${m.jobId}`, 'See the job'] : null;
  return role === 'company'
    ? [`/recruiter/applicants/${m.applicationId}`, 'See the application']
    : [`/candidate/applications/${m.applicationId}`, 'See the application'];
}

export const NotificationsPage: React.FC = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['notifications', page],
    queryFn: () => apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>(`/notifications?page=${page}`),
  });
  const markRead = useMutation({
    mutationFn: (path: string) => apiRequest(`/notifications/${path}`, { method: 'PATCH' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const notifications = data?.data.notifications || [];
  const unread = data?.data.unreadCount || 0;

  return (
    <div className="narrow">
      <PageHeader
        title="Notifications"
        guide="notifications"
        description={data && (unread > 0 ? `${unread} you have not read` : 'You have read everything.')}
        actions={unread > 0 && (
          <button type="button" className="btn btn-secondary" disabled={markRead.isPending} onClick={() => markRead.mutate('read-all')}>Mark all as read</button>
        )}
      />
      <div className="stack">
        {markRead.error && <Message value={{ ok: false, text: errorText(markRead.error) }} />}
        {isLoading && <LoadingState />}
        {error && <ErrorState message={errorText(error)} onRetry={() => void refetch()} />}
        {data && notifications.length === 0 && <EmptyState title="You're all caught up" description="News about your account appears here." />}
        {notifications.length > 0 && (
          <div className="rows">
            {notifications.map((n) => {
              const link = target(n, user?.role);
              return (
                <article key={n._id} aria-label={n.title}>
                  <div className="ai-row">
                    <div>
                      <h2 className="record-title">{n.title} {!n.isRead && <span className="badge badge-info">New</span>}</h2>
                      <p className="ui">{n.message}</p>
                      <p className="muted small">{dateTime(n.createdAt)}</p>
                      {link && (
                        <p className="ui"><Link to={link[0]} onClick={() => { if (!n.isRead) markRead.mutate(`${n._id}/read`); }}>{link[1]}</Link></p>
                      )}
                    </div>
                    {!n.isRead && (
                      <button type="button" className="btn btn-quiet" aria-label={`Mark read: ${n.title}`} disabled={markRead.isPending} onClick={() => markRead.mutate(`${n._id}/read`)}>
                        Mark read
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <Pager meta={data?.meta} onPage={setPage} />
      </div>
    </div>
  );
};
