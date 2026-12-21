import { useMemo, useSyncExternalStore } from 'react';

/**
 * Jobs a candidate wants to come back to. The API has no place for them, so only their ids are kept,
 * in this browser and separately for each account.
 */
const key = (userId: string) => `hirelens_saved_jobs:${userId}`;
const MAX_SAVED = 100;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener('storage', listener); // Saved in another tab.
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
};

function parse(text: string | null): string[] {
  try {
    const value: unknown = JSON.parse(text || '[]');
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && /^[0-9a-f]{24}$/.test(id)) : [];
  } catch {
    return [];
  }
}

export const forgetSavedJobs = (userId: string) => localStorage.removeItem(key(userId));

export function useSavedJobs(userId: string) {
  const stored = useSyncExternalStore(subscribe, () => localStorage.getItem(key(userId)));
  const ids = useMemo(() => parse(stored), [stored]);
  const toggle = (jobId: string) => {
    const next = ids.includes(jobId) ? ids.filter((id) => id !== jobId) : [jobId, ...ids].slice(0, MAX_SAVED);
    localStorage.setItem(key(userId), JSON.stringify(next));
    listeners.forEach((l) => l());
  };
  return { ids, toggle };
}
