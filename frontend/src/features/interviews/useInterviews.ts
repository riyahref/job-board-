import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import type { Interview } from '../../types/api';

export const isOpen = (iv: Interview) => iv.status === 'scheduled' || iv.status === 'rescheduled';

/** Open interviews still to come, soonest first. */
export const upcomingOf = (interviews: Interview[]) =>
  interviews
    .filter((iv) => isOpen(iv) && new Date(iv.scheduledAt) > new Date())
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

/** The API answers with at most 100, the latest dates first, so what is still to come is included. */
export const useInterviews = (enabled = true) =>
  useQuery({
    queryKey: ['interviews', 'all'],
    queryFn: () => apiRequest<{ interviews: Interview[] }>('/interviews?limit=100'),
    enabled,
  });
