import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/StateViews';
import { Pager } from '../../components/ui/Controls';
import type { NotificationItem } from '../../types/api';

export const NotificationsPage: React.FC = () => {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useQuery({
    queryKey: ['notifications', page],
    queryFn: () => apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>(`/notifications?page=${page}`),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAll = useMutation({
    mutationFn: () => apiRequest('/notifications/read-all', { method: 'PATCH' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={(error as Error).message} />;

  const notifications = data?.data.notifications || [];
  const unreadCount = data?.data.unreadCount || 0;

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>Notifications ({unreadCount} unread)</h1>
        {unreadCount > 0 && (
          <button type="button" className="btn btn-secondary" onClick={() => markAll.mutate()}>
            Mark All Read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState title="You're all caught up" description="No notifications yet." />
      ) : (
        notifications.map((n) => (
          <div key={n._id} className="card" style={{ borderLeft: n.isRead ? undefined : '4px solid var(--primary)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: '0.5rem' }}>
              <div>
                <strong>{n.title}</strong>
                <p style={{ margin: '0.25rem 0' }}>{n.message}</p>
                <small style={{ color: 'var(--text-muted)' }}>{new Date(n.createdAt).toLocaleString()}</small>
              </div>
              {!n.isRead && (
                <button type="button" className="btn btn-secondary" onClick={() => markRead.mutate(n._id)}>
                  Mark Read
                </button>
              )}
            </div>
          </div>
        ))
      )}
      <Pager meta={data?.meta} onPage={setPage} />
    </div>
  );
};
